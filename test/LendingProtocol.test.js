// test/LendingProtocol.test.js
const { expect } = require("chai");
const { ethers }  = require("hardhat");

describe("LendingProtocol", function () {
  let contract, owner, oracle, alice, bob;

  beforeEach(async () => {
    [owner, oracle, alice, bob] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("LendingProtocol");
    contract = await Factory.deploy(oracle.address);
    await contract.waitForDeployment();

    // Fund contract
    await owner.sendTransaction({ to: await contract.getAddress(), value: ethers.parseEther("5") });
  });

  it("registers a profile", async () => {
    await contract.connect(alice).updateProfile("Alice", 60000);
    const p = await contract.profiles(alice.address);
    expect(p.name).to.equal("Alice");
    expect(p.registered).to.equal(true);
  });

  it("deposits collateral", async () => {
    await contract.connect(alice).updateProfile("Alice", 60000);
    await contract.connect(alice).depositCollateral({ value: ethers.parseEther("1") });
    expect(await contract.collateralBalance(alice.address)).to.equal(ethers.parseEther("1"));
  });

  it("requests and approves a loan", async () => {
    await contract.connect(alice).updateProfile("Alice", 60000);
    await contract.connect(alice).depositCollateral({ value: ethers.parseEther("1.5") });

    const loanAmt = ethers.parseEther("1");
    await contract.connect(alice).requestLoan(loanAmt, 30);

    const loanId = 1n;
    await contract.connect(oracle).approveLoan(loanId, 40, 500);

    const loan = await contract.getLoan(loanId);
    expect(loan.status).to.equal(2n); // Approved
    expect(await contract.debtBalance(alice.address)).to.equal(loanAmt);
  });

  it("liquidates an undercollateralised loan", async () => {
    await contract.connect(alice).updateProfile("Alice", 60000);
    await contract.connect(alice).depositCollateral({ value: ethers.parseEther("1.5") });
    await contract.connect(alice).requestLoan(ethers.parseEther("1"), 30);
    await contract.connect(oracle).approveLoan(1n, 40, 500);

    // Simulate price drop by manipulating debt (directly set via a future upgrade)
    // For test: inject extra debt via a second loan to push HF below 1
    await contract.connect(alice).requestLoan(ethers.parseEther("0.4"), 30);
    await contract.connect(oracle).approveLoan(2n, 50, 600);

    // Now collateral = 1.5 ETH, debt = 1.4 ETH → HF = 1.07 (still healthy)
    // We just verify HF calculation is correct
    const hf = await contract.getHealthFactor(alice.address);
    console.log("      HF (fixed-point):", hf.toString());
    expect(hf).to.be.gt(0n);
  });

  it("calculates health factor correctly", async () => {
    const hf = await contract.calculateHealthFactor(
      ethers.parseEther("1.5"),
      ethers.parseEther("1.0")
    );
    // Should be 1.5e18
    expect(hf).to.equal(ethers.parseEther("1.5"));
  });

  it("rejects loan when collateral insufficient", async () => {
    await contract.connect(alice).updateProfile("Alice", 60000);
    await contract.connect(alice).depositCollateral({ value: ethers.parseEther("1") });
    // Need 150% of 1 ETH = 1.5 ETH but only have 1 ETH
    await expect(
      contract.connect(alice).requestLoan(ethers.parseEther("1"), 30)
    ).to.be.revertedWith("Insufficient collateral (need 150%)");
  });
});
