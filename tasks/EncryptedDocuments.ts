import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";
import { Wallet, ethers } from "ethers";

task("task:doc-address", "Prints the EncryptedDocuments address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;
  const documents = await deployments.get("EncryptedDocuments");
  console.log("EncryptedDocuments address is " + documents.address);
});

task("task:doc-create", "Creates a document with an encrypted key")
  .addParam("name", "Document name")
  .addOptionalParam("address", "Optionally specify the EncryptedDocuments contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address }
      : await deployments.get("EncryptedDocuments");

    const [signer] = await hre.ethers.getSigners();
    const contract = await hre.ethers.getContractAt("EncryptedDocuments", deployment.address);

    const randomKey = Wallet.createRandom().address;
    const encryptedKey = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .addAddress(randomKey)
      .encrypt();

    const tx = await contract.connect(signer).createDocument(taskArguments.name, encryptedKey.handles[0], encryptedKey.inputProof);
    await tx.wait();

    const docId = await contract.getDocumentCount();
    console.log(`Document created: id=${docId.toString()} name="${taskArguments.name}" key=${randomKey}`);
  });

task("task:doc-info", "Reads document metadata")
  .addParam("docid", "Document id")
  .addOptionalParam("address", "Optionally specify the EncryptedDocuments contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments } = hre;

    const deployment = taskArguments.address
      ? { address: taskArguments.address }
      : await deployments.get("EncryptedDocuments");

    const contract = await hre.ethers.getContractAt("EncryptedDocuments", deployment.address);
    const [name, owner, updatedAt] = await contract.getDocumentInfo(taskArguments.docid);
    console.log(`Document ${taskArguments.docid}: name="${name}" owner=${owner} updatedAt=${updatedAt.toString()}`);
  });

task("task:doc-decrypt-key", "Decrypts the encrypted key for a document")
  .addParam("docid", "Document id")
  .addOptionalParam("address", "Optionally specify the EncryptedDocuments contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address }
      : await deployments.get("EncryptedDocuments");

    const [signer] = await hre.ethers.getSigners();
    const contract = await hre.ethers.getContractAt("EncryptedDocuments", deployment.address);
    const [, encryptedKey] = await contract.getDocumentCiphertext(taskArguments.docid, signer.address);

    const clearKey = await fhevm.userDecryptEuint(
      FhevmType.eaddress,
      encryptedKey,
      deployment.address,
      signer,
    );

    const clearAddress =
      typeof clearKey === "string" ? ethers.getAddress(clearKey) : ethers.getAddress(ethers.toBeHex(clearKey, 20));
    console.log(`Document ${taskArguments.docid} decrypted key: ${clearAddress}`);
  });

task("task:doc-grant", "Grants access to a document")
  .addParam("docid", "Document id")
  .addParam("grantee", "Address to grant")
  .addOptionalParam("address", "Optionally specify the EncryptedDocuments contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments } = hre;

    const deployment = taskArguments.address
      ? { address: taskArguments.address }
      : await deployments.get("EncryptedDocuments");

    const [signer] = await hre.ethers.getSigners();
    const contract = await hre.ethers.getContractAt("EncryptedDocuments", deployment.address);
    const tx = await contract.connect(signer).grantAccess(taskArguments.docid, taskArguments.grantee);
    await tx.wait();
    console.log(`Granted access to ${taskArguments.grantee} for document ${taskArguments.docid}`);
  });

task("task:doc-update", "Updates document encrypted body (expects encrypted payload)")
  .addParam("docid", "Document id")
  .addParam("body", "Encrypted body payload")
  .addOptionalParam("address", "Optionally specify the EncryptedDocuments contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments } = hre;

    const deployment = taskArguments.address
      ? { address: taskArguments.address }
      : await deployments.get("EncryptedDocuments");

    const [signer] = await hre.ethers.getSigners();
    const contract = await hre.ethers.getContractAt("EncryptedDocuments", deployment.address);
    const tx = await contract.connect(signer).updateDocument(taskArguments.docid, taskArguments.body);
    await tx.wait();
    console.log(`Updated document ${taskArguments.docid}`);
  });
