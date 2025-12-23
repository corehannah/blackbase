import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { EncryptedDocuments, EncryptedDocuments__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("EncryptedDocuments")) as EncryptedDocuments__factory;
  const documentsContract = (await factory.deploy()) as EncryptedDocuments;
  const documentsContractAddress = await documentsContract.getAddress();

  return { documentsContract, documentsContractAddress };
}

describe("EncryptedDocuments", function () {
  let signers: Signers;
  let documentsContract: EncryptedDocuments;
  let documentsContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ documentsContract, documentsContractAddress } = await deployFixture());
  });

  it("creates a document and decrypts the stored key", async function () {
    const keyAddress = ethers.Wallet.createRandom().address;
    const encryptedKey = await fhevm
      .createEncryptedInput(documentsContractAddress, signers.alice.address)
      .addAddress(keyAddress)
      .encrypt();

    const tx = await documentsContract
      .connect(signers.alice)
      .createDocument("Research Draft", encryptedKey.handles[0], encryptedKey.inputProof);
    await tx.wait();

    const docCount = await documentsContract.getDocumentCount();
    expect(docCount).to.eq(1n);

    const [name, owner] = await documentsContract.getDocumentInfo(1);
    expect(name).to.eq("Research Draft");
    expect(owner).to.eq(signers.alice.address);

    const ownerDocs = await documentsContract.getDocumentsByOwner(signers.alice.address);
    expect(ownerDocs.map((id) => id.toString())).to.deep.eq(["1"]);

    const [encryptedBody, encryptedStoredKey] = await documentsContract.getDocumentCiphertext(1, signers.alice.address);
    expect(encryptedBody).to.eq("");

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

  it("enforces access control on updates", async function () {
    const keyAddress = ethers.Wallet.createRandom().address;
    const encryptedKey = await fhevm
      .createEncryptedInput(documentsContractAddress, signers.alice.address)
      .addAddress(keyAddress)
      .encrypt();

    const tx = await documentsContract
      .connect(signers.alice)
      .createDocument("Shared Notes", encryptedKey.handles[0], encryptedKey.inputProof);
    await tx.wait();

    await expect(documentsContract.connect(signers.bob).updateDocument(1, "ciphertext"))
      .to.be.revertedWithCustomError(documentsContract, "AccessDenied");

    const grantTx = await documentsContract.connect(signers.alice).grantAccess(1, signers.bob.address);
    await grantTx.wait();

    const updateTx = await documentsContract.connect(signers.bob).updateDocument(1, "ciphertext");
    await updateTx.wait();

    const [encryptedBody] = await documentsContract.getDocumentCiphertext(1, signers.alice.address);
    expect(encryptedBody).to.eq("ciphertext");
  });
});
