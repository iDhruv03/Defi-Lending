// backend/index.js
// ─────────────────────────────────────────────────────────────────────────────
//  Oracle + Credit Scoring API Server
//  Acts as a trusted oracle that evaluates loans off-chain and writes
//  the decision back to the smart contract.
// ─────────────────────────────────────────────────────────────────────────────
require("dotenv").config();
const express  = require("express");
const cors     = require("cors");
const morgan   = require("morgan");
const { ethers } = require("ethers");
const fs       = require("fs");
const path     = require("path");

const { evaluateLoan, computeCreditScore } = require("./creditScoring");

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// ─────────────────────────────────────────────
//  Blockchain setup (oracle signer)
// ─────────────────────────────────────────────
let contract = null;
let provider = null;
let oracleSigner = null;

function loadContract() {
  try {
    const deploymentPath = path.join(__dirname, "../deployment.json");
    const abiPath        = path.join(__dirname, "./abi/LendingProtocol.json");

    if (!fs.existsSync(deploymentPath) || !fs.existsSync(abiPath)) {
      console.warn("⚠️  deployment.json or ABI not found. Run deploy first.");
      return;
    }

    const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
    const { abi, address } = JSON.parse(fs.readFileSync(abiPath, "utf8"));

    const rpcUrl     = process.env.RPC_URL || "http://127.0.0.1:8545";
    const privateKey = process.env.ORACLE_PRIVATE_KEY;

    provider     = new ethers.JsonRpcProvider(rpcUrl);
    oracleSigner = privateKey
      ? new ethers.Wallet(privateKey, provider)
      : null;

    contract = new ethers.Contract(address, abi, oracleSigner || provider);
    console.log("✅ Connected to contract at", address);
    console.log("   Oracle:", oracleSigner ? oracleSigner.address : "READ-ONLY (set ORACLE_PRIVATE_KEY)");
  } catch (err) {
    console.error("❌ Failed to load contract:", err.message);
  }
}

loadContract();

// ─────────────────────────────────────────────
//  ROUTES
// ─────────────────────────────────────────────

/**
 * GET /health
 * Basic health check.
 */
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    contractConnected: !!contract,
    oracleReady: !!oracleSigner,
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /get-credit-score
 * Body: { incomeUSD, existingDebt, loanAmountUSD, employmentYears }
 * Returns credit score details (off-chain only, no blockchain write).
 */
app.post("/get-credit-score", (req, res) => {
  const { incomeUSD, existingDebt, loanAmountUSD, employmentYears } = req.body;

  if ([incomeUSD, existingDebt, loanAmountUSD, employmentYears].some(v => v === undefined || v < 0)) {
    return res.status(400).json({ error: "Missing or invalid fields: incomeUSD, existingDebt, loanAmountUSD, employmentYears" });
  }

  const result = computeCreditScore({ incomeUSD, existingDebt, loanAmountUSD, employmentYears });

  res.json({
    success: true,
    data: {
      finalCreditScore: result.finalScore,
      knnScore:         result.knnScore,
      formulaScore:     result.formulaScore,
      scoreBand:        scoreBand(result.finalScore),
    },
  });
});

/**
 * POST /evaluate-loan
 * Body: {
 *   borrowerAddress,   // Ethereum address
 *   loanId,            // uint256 loan ID from contract
 *   incomeUSD,
 *   existingDebt,
 *   loanAmountUSD,
 *   employmentYears,
 *   sendToChain        // boolean: write result to contract?
 * }
 * Evaluates loan eligibility and optionally calls approveLoan / rejectLoan.
 */
app.post("/evaluate-loan", async (req, res) => {
  const {
    borrowerAddress,
    loanId,
    incomeUSD,
    existingDebt,
    loanAmountUSD,
    employmentYears,
    sendToChain = false,
  } = req.body;

  if (!borrowerAddress || loanId === undefined) {
    return res.status(400).json({ error: "borrowerAddress and loanId are required" });
  }

  // Off-chain credit evaluation
  const evaluation = evaluateLoan({ incomeUSD, existingDebt, loanAmountUSD, employmentYears });

  let txHash = null;
  let onChainError = null;

  // Oracle writes decision to blockchain
  if (sendToChain && contract && oracleSigner) {
    try {
      const loanIdBn = BigInt(loanId);

      if (evaluation.approved) {
        const tx = await contract.approveLoan(
          loanIdBn,
          BigInt(evaluation.riskScore),
          BigInt(evaluation.interestRateBps)
        );
        await tx.wait();
        txHash = tx.hash;
        console.log(`✅ Loan ${loanId} approved on-chain. Tx: ${txHash}`);

        // Also update credit score on-chain
        const scoreTx = await contract.setCreditScore(borrowerAddress, BigInt(evaluation.creditScore));
        await scoreTx.wait();
        console.log(`✅ Credit score ${evaluation.creditScore} recorded on-chain for ${borrowerAddress}`);
      } else {
        const tx = await contract.rejectLoan(loanIdBn, evaluation.reason);
        await tx.wait();
        txHash = tx.hash;
        console.log(`❌ Loan ${loanId} rejected on-chain. Tx: ${txHash}`);
      }
    } catch (err) {
      console.error("On-chain write failed:", err.message);
      onChainError = err.message;
    }
  } else if (sendToChain && !oracleSigner) {
    onChainError = "Oracle private key not configured (ORACLE_PRIVATE_KEY env var)";
  }

  res.json({
    success: true,
    evaluation,
    onChain: {
      attempted: sendToChain,
      txHash,
      error: onChainError,
    },
  });
});

/**
 * GET /loan/:loanId
 * Reads loan data directly from the blockchain.
 */
app.get("/loan/:loanId", async (req, res) => {
  if (!contract) return res.status(503).json({ error: "Contract not connected" });

  try {
    const loan = await contract.getLoan(BigInt(req.params.loanId));
    res.json({
      success: true,
      loan: {
        id:             loan.id.toString(),
        borrower:       loan.borrower,
        collateralWei:  loan.collateralWei.toString(),
        loanAmountWei:  loan.loanAmountWei.toString(),
        interestRate:   loan.interestRate.toString(),
        startTime:      loan.startTime.toString(),
        dueTime:        loan.dueTime.toString(),
        status:         loanStatusLabel(Number(loan.status)),
        riskScore:      loan.riskScore.toString(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /health-factor/:address
 */
app.get("/health-factor/:address", async (req, res) => {
  if (!contract) return res.status(503).json({ error: "Contract not connected" });

  try {
    const hf = await contract.getHealthFactor(req.params.address);
    const hfFloat = Number(hf) / 1e18;
    res.json({
      success: true,
      healthFactor: hfFloat,
      healthy: hfFloat >= 1,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function scoreBand(score) {
  if (score >= 750) return "Excellent";
  if (score >= 700) return "Good";
  if (score >= 650) return "Fair";
  if (score >= 600) return "Poor";
  return "Very Poor";
}

function loanStatusLabel(n) {
  return ["None", "Pending", "Approved", "Rejected", "Repaid", "Liquidated"][n] || "Unknown";
}

// ─────────────────────────────────────────────
//  START
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Oracle API running at http://localhost:${PORT}`);
  console.log("   Endpoints:");
  console.log("   POST /evaluate-loan");
  console.log("   POST /get-credit-score");
  console.log("   GET  /loan/:loanId");
  console.log("   GET  /health-factor/:address\n");
});
