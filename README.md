# LendChain — Decentralized Lending Protocol
### College-Level Working Prototype

A full-stack decentralized lending platform built with Solidity, Hardhat, Node.js, and React.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                          │
│  Connect Wallet · Deposit Collateral · Request Loan · Repay      │
│  Ethers.js ↔ MetaMask ↔ Smart Contract                          │
└───────────────────────────┬─────────────────────────────────────┘
                            │ REST API calls
┌───────────────────────────▼─────────────────────────────────────┐
│                    BACKEND / ORACLE (Node.js)                    │
│  POST /evaluate-loan    → k-NN + Formula credit scoring          │
│  POST /get-credit-score → Off-chain score only                   │
│  GET  /loan/:id         → Read from blockchain                   │
│  GET  /health-factor/:addr                                       │
│                                                                  │
│  Oracle Signer → writes approveLoan() / rejectLoan() on-chain    │
└───────────────────────────┬─────────────────────────────────────┘
                            │ ethers.js (oracle wallet)
┌───────────────────────────▼─────────────────────────────────────┐
│                BLOCKCHAIN LAYER (Hardhat / Solidity)             │
│                                                                  │
│  LendingProtocol.sol                                             │
│  ├── updateProfile()      → register borrower                    │
│  ├── depositCollateral()  → lock ETH                             │
│  ├── requestLoan()        → create Pending loan                  │
│  ├── approveLoan()        → oracle only, disburse funds          │
│  ├── rejectLoan()         → oracle only                          │
│  ├── repayLoan()          → pay principal + interest             │
│  ├── liquidateLoan()      → anyone, when HF < 1                  │
│  └── calculateHealthFactor() → collateral / debt                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Folder Structure

```
defi-lending/
├── contracts/
│   └── LendingProtocol.sol       ← Solidity smart contract
│
├── scripts/
│   └── deploy.js                 ← Hardhat deployment script
│
├── test/
│   └── LendingProtocol.test.js   ← Hardhat/Mocha tests
│
├── backend/
│   ├── index.js                  ← Express oracle server
│   ├── creditScoring.js          ← k-NN + formula scoring engine
│   ├── package.json
│   ├── .env.example
│   └── abi/                      ← Auto-generated after deploy
│       └── LendingProtocol.json
│
├── frontend/
│   ├── public/
│   │   └── index.html
│   │   └── abi/                  ← Auto-generated after deploy
│   │       └── LendingProtocol.json
│   ├── src/
│   │   ├── App.js
│   │   ├── index.js
│   │   ├── hooks/
│   │   │   └── useWeb3.js        ← MetaMask + contract connection
│   │   ├── components/
│   │   │   ├── WalletConnect.jsx
│   │   │   ├── Dashboard.jsx     ← Collateral / debt / HF / loans
│   │   │   └── ActionPanel.jsx   ← Profile / Collateral / Loan / Evaluate tabs
│   │   └── utils/
│   │       └── helpers.js
│   └── package.json
│
├── hardhat.config.js
├── package.json
└── deployment.json               ← Auto-generated after deploy
```

---

## Prerequisites

| Tool         | Version  | Install                                  |
|--------------|----------|------------------------------------------|
| Node.js      | 18+      | https://nodejs.org                       |
| npm          | 9+       | bundled with Node                        |
| MetaMask     | latest   | https://metamask.io (browser extension)  |
| Git          | any      | https://git-scm.com                      |

---

## Step-by-Step: Run Locally

### Step 1 — Install root dependencies (Hardhat)

```bash
cd defi-lending
npm install
```

### Step 2 — Compile the smart contract

```bash
npx hardhat compile
```

You should see: `Compiled 1 Solidity file successfully`

---

### Step 3 — Start a local Hardhat blockchain node

Open a **new terminal** and run:

```bash
npx hardhat node
```

This starts a local Ethereum node at `http://127.0.0.1:8545`.

You'll see 20 test accounts printed with their private keys. **Copy accounts[0] and accounts[1]** — you'll need them.

```
Account #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 (10000 ETH)
Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

Account #1: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 (10000 ETH)
Private Key: 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
```

> Account #0 = deployer/owner  
> Account #1 = oracle signer  

---

### Step 4 — Deploy the contract

Open a **second terminal** (keep node running):

```bash
npx hardhat run scripts/deploy.js --network localhost
```

Expected output:
```
Deploying with account: 0xf39Fd6e51aa...
Oracle address        : 0x70997970C51...
✅ LendingProtocol deployed to: 0x5FbDB2315...
✅ Contract funded with 1 ETH
✅ Deployment info saved to deployment.json
✅ ABI copied to backend/abi/LendingProtocol.json
✅ ABI copied to frontend/src/abi/LendingProtocol.json
```

---

### Step 5 — Configure and start the backend (Oracle API)

```bash
cd backend
npm install

# Copy env file
cp .env.example .env
```

Edit `.env` — the default values work for local Hardhat:

```env
PORT=3001
RPC_URL=http://127.0.0.1:8545
ORACLE_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
```

> Use account[1]'s private key (the oracle account from Step 3)

```bash
npm start
```

You should see:
```
✅ Connected to contract at 0x5FbDB2315...
   Oracle: 0x70997970C51...
🚀 Oracle API running at http://localhost:3001
```

---

### Step 6 — Start the frontend

Open a **third terminal**:

```bash
cd frontend
npm install
npm start
```

Opens at `http://localhost:3000`

---

### Step 7 — Connect MetaMask

1. Open MetaMask → Add Network manually:
   - **Network Name:** Hardhat Local
   - **RPC URL:** `http://127.0.0.1:8545`
   - **Chain ID:** `31337`
   - **Currency:** ETH

2. Import a test account:
   - Click "Import Account"
   - Paste account #2's private key (use a different account from deployer/oracle):
     ```
     0x5de4111afa1a4b94908f83103eb1f1706367c2e68ea870594801193f3d0f4a52
     ```

3. Click **Connect MetaMask** in the app.

---

## Complete User Flow

```
1. [Profile Tab]
   → Enter name + income → "Register Profile"
   → Writes to blockchain

2. [Collateral Tab]
   → Enter ETH amount → "Deposit Collateral"
   → Must deposit ≥150% of desired loan

3. [Request Loan Tab]
   → Enter loan amount + duration → "Request Loan"
   → Creates a Pending loan on-chain, returns Loan ID

4. [Evaluate Tab]   ← Oracle integration
   → Enter Loan ID + financial details
   → Toggle "Send to blockchain" ON
   → Click "Evaluate via Oracle"
   → Backend scores you (k-NN + formula)
   → Oracle wallet calls approveLoan() or rejectLoan() on-chain
   → ETH disbursed to your wallet if approved

5. [Dashboard]
   → See your collateral, debt, and Health Factor
   → If HF < 1: liquidation risk

6. [Repay Tab]
   → Enter Loan ID + repayment ETH (principal + interest)
   → Loan marked Repaid
```

---

## Credit Scoring System

The backend uses an **ensemble** of two methods:

### k-NN (k=3 Nearest Neighbours)
- Compares applicant against 10 reference profiles
- Normalises features to [0,1] for fair comparison
- Euclidean distance determines 3 nearest neighbours
- Averages their credit scores

### Formula-Based Score
Weighted composite (maps to FICO 300-850):

| Factor               | Weight |
|----------------------|--------|
| Annual Income        | 35%    |
| Debt-to-Income Ratio | 30%    |
| Employment Years     | 20%    |
| Loan-to-Income Ratio | 15%    |

### Final Score = Average(k-NN, Formula)

| Score Range | Band       | Approved? | Interest Rate |
|-------------|------------|-----------|---------------|
| 750 - 850   | Excellent  | ✓         | 3% APR        |
| 700 - 749   | Good       | ✓         | 5% APR        |
| 650 - 699   | Fair       | ✓         | 7% APR        |
| 600 - 649   | Poor       | ✓         | 10% APR       |
| < 600       | Very Poor  | ✗         | Rejected      |

---

## Health Factor & Liquidation

```
Health Factor = collateralBalance / debtBalance

HF ≥ 1.5  →  Safe (green)
HF ≥ 1.0  →  Warning (yellow)  
HF < 1.0  →  Liquidatable (red)
```

When `HF < 1`, anyone can call `liquidateLoan(loanId)`:
- Borrower's collateral is seized
- Liquidator receives collateral + 5% bonus
- Borrower's debt is cleared

### Simulate Liquidation (Hardhat console)

```javascript
npx hardhat console --network localhost

const contract = await ethers.getContractAt("LendingProtocol", "YOUR_CONTRACT_ADDRESS")

// Check HF of an address
const hf = await contract.getHealthFactor("BORROWER_ADDRESS")
console.log(Number(hf) / 1e18)  // Should be < 1 to liquidate

// Trigger liquidation
await contract.liquidateLoan(1)
```

---

## Oracle Flow Diagram

```
User fills Evaluate form
        │
        ▼
POST /evaluate-loan (backend)
        │
        ├── computeCreditScore() [k-NN + formula]
        │
        ├── IF approved:
        │     contract.approveLoan(loanId, riskScore, interestRate)
        │     contract.setCreditScore(borrower, score)
        │     → ETH disbursed to borrower
        │
        └── IF rejected:
              contract.rejectLoan(loanId, reason)
              → Loan marked Rejected
```

---

## Test the API directly (curl)

```bash
# Credit score only (no blockchain write)
curl -X POST http://localhost:3001/get-credit-score \
  -H "Content-Type: application/json" \
  -d '{"incomeUSD":60000,"existingDebt":5000,"loanAmountUSD":10000,"employmentYears":5}'

# Full loan evaluation + oracle write
curl -X POST http://localhost:3001/evaluate-loan \
  -H "Content-Type: application/json" \
  -d '{
    "borrowerAddress": "0xYOUR_ADDRESS",
    "loanId": 1,
    "incomeUSD": 60000,
    "existingDebt": 5000,
    "loanAmountUSD": 10000,
    "employmentYears": 5,
    "sendToChain": true
  }'

# Get loan from chain
curl http://localhost:3001/loan/1

# Get health factor
curl http://localhost:3001/health-factor/0xYOUR_ADDRESS
```

---

## Run Tests

```bash
# From root directory (with hardhat node running)
npx hardhat test
```

---

## Deploy to Sepolia Testnet

1. Get Sepolia ETH from https://sepoliafaucet.com
2. Get RPC URL from https://infura.io or https://alchemy.com
3. Create `.env` in root:

```env
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_KEY
PRIVATE_KEY=0xYOUR_DEPLOYER_PRIVATE_KEY
```

4. Deploy:
```bash
npx hardhat run scripts/deploy.js --network sepolia
```

---

## Tech Stack Summary

| Layer      | Technology               | Purpose                         |
|------------|--------------------------|----------------------------------|
| Blockchain | Solidity 0.8.19          | Smart contract logic             |
| Dev Tools  | Hardhat                  | Compile, test, deploy, local node|
| Backend    | Node.js + Express        | Oracle API + credit scoring      |
| Scoring    | k-NN + weighted formula  | Credit evaluation engine         |
| Frontend   | React 18                 | User interface                   |
| Web3       | Ethers.js v6             | Blockchain interaction           |
| Wallet     | MetaMask                 | Transaction signing              |

---

## Known Limitations (by design for college prototype)

- Price oracle is mocked (real DeFi uses Chainlink for ETH/USD price feeds)
- Single collateral type (ETH only; production uses multiple assets)
- No interest accrual compounding (simple linear interest)
- Oracle is centralised (production uses decentralised oracle networks)
- No governance / upgradeability
- Credit data is self-reported (not verified on-chain)

---

*Built as a college-level DeFi prototype demonstrating hybrid on-chain/off-chain architecture.*
