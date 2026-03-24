// scripts/deploy.js
const hre = require("hardhat");
const fs  = require("fs");
const path = require("path");

async function main() {
  const [deployer, oracle] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Oracle address        :", oracle.address);

  // Deploy the contract
  const LendingProtocol = await hre.ethers.getContractFactory("LendingProtocol");
  const contract = await LendingProtocol.deploy(oracle.address);
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("✅ LendingProtocol deployed to:", address);

  // Fund the contract with 1 ETH so it can disburse loans
  const fundTx = await deployer.sendTransaction({ to: address, value: hre.ethers.parseEther("1.0") });
  await fundTx.wait();
  console.log("✅ Contract funded with 1 ETH");

  // Write deployment info for backend & frontend to consume
  const info = {
    contractAddress: address,
    oracleAddress:   oracle.address,
    deployerAddress: deployer.address,
    network:         hre.network.name,
    chainId:         (await hre.ethers.provider.getNetwork()).chainId.toString(),
    deployedAt:      new Date().toISOString(),
  };

  const outPath = path.join(__dirname, "../deployment.json");
  fs.writeFileSync(outPath, JSON.stringify(info, null, 2));
  console.log("✅ Deployment info saved to deployment.json");

  // Copy ABI to backend and frontend
  const artifactPath = path.join(__dirname, "../artifacts/contracts/LendingProtocol.sol/LendingProtocol.json");
  const artifact     = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const abiDest = [
    path.join(__dirname, "../backend/abi/LendingProtocol.json"),
    path.join(__dirname, "../frontend/src/abi/LendingProtocol.json"),
  ];

  abiDest.forEach((dest) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify({ abi: artifact.abi, address }, null, 2));
    console.log("✅ ABI copied to", dest);
  });
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
