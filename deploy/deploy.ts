import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedDocuments = await deploy("EncryptedDocuments", {
    from: deployer,
    log: true,
  });

  console.log(`EncryptedDocuments contract: `, deployedDocuments.address);
};
export default func;
func.id = "deploy_encrypted_documents"; // id required to prevent reexecution
func.tags = ["EncryptedDocuments"];
