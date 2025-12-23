import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm, deployments } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { EncryptedDocuments } from "../types";

type Signers = {
  alice: HardhatEthersSigner;
};

describe("EncryptedDocumentsSepolia", function () {
  let signers: Signers;
  let documentsContract: EncryptedDocuments;
  let documentsContractAddress: string;
  let step: number;
  let steps: number;

  function progress(message: string) {
    console.log(`${++step}/${steps} ${message}`);
  }

  before(async function () {
    if (fhevm.isMock) {
      console.warn(`This hardhat test suite can only run on Sepolia Testnet`);
      this.skip();
    }

    try {
      const documentsDeployment = await deployments.get("EncryptedDocuments");
      documentsContractAddress = documentsDeployment.address;
      documentsContract = await ethers.getContractAt("EncryptedDocuments", documentsDeployment.address);
    } catch (e) {
      (e as Error).message += ". Call 'npx hardhat deploy --network sepolia'";
      throw e;
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { alice: ethSigners[0] };
  });

  beforeEach(async () => {
    step = 0;
    steps = 0;
  });

  it("creates a document and decrypts the key", async function () {
    steps = 8;

    this.timeout(4 * 40000);

    const keyAddress = ethers.Wallet.createRandom().address;

    progress("Encrypting document key...");
    const encryptedKey = await fhevm
      .createEncryptedInput(documentsContractAddress, signers.alice.address)
      .addAddress(keyAddress)
      .encrypt();

    progress(`Call createDocument() on ${documentsContractAddress}...`);
    const tx = await documentsContract
      .connect(signers.alice)
      .createDocument("Sepolia Draft", encryptedKey.handles[0], encryptedKey.inputProof);
    await tx.wait();

    progress("Fetching document id...");
    const docId = await documentsContract.getDocumentCount();
    expect(docId).to.not.eq(0n);

    progress("Fetching encrypted key handle...");
    const [, encryptedStoredKey] = await documentsContract.getDocumentCiphertext(docId, signers.alice.address);

    progress("Decrypting key...");
    const clearKey = await fhevm.userDecryptEuint(
      FhevmType.eaddress,
      encryptedStoredKey,
      documentsContractAddress,
      signers.alice,
    );

    const clearAddress =
      typeof clearKey === "string" ? ethers.getAddress(clearKey) : ethers.getAddress(ethers.toBeHex(clearKey, 20));
    expect(clearAddress).to.eq(keyAddress);
  });
});
