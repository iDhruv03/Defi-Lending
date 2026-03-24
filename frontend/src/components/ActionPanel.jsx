// frontend/src/components/ActionPanel.jsx
import React, { useState } from "react";
import { ethers } from "ethers";
import { callBackend } from "../utils/helpers";

const TABS = ["Profile", "Collateral", "Request Loan", "Repay", "Evaluate"];

export default function ActionPanel({ contract, account, onSuccess }) {
  const [activeTab, setActiveTab]   = useState(0);
  const [txStatus, setTxStatus]     = useState(null); // { type: "pending"|"success"|"error", msg }

  const notify = (type, msg) => {
    setTxStatus({ type, msg });
    if (type === "success") setTimeout(() => { setTxStatus(null); onSuccess(); }, 3000);
  };

  return (
    <div style={styles.panel}>
      <div style={styles.tabs}>
        {TABS.map((t, i) => (
          <button
            key={t}
            style={{ ...styles.tab, ...(activeTab === i ? styles.tabActive : {}) }}
            onClick={() => { setActiveTab(i); setTxStatus(null); }}
          >
            {t}
          </button>
        ))}
      </div>
      <div style={styles.content}>
        {activeTab === 0 && <ProfileForm contract={contract} notify={notify} />}
        {activeTab === 1 && <CollateralForm contract={contract} notify={notify} />}
        {activeTab === 2 && <LoanRequestForm contract={contract} notify={notify} />}
        {activeTab === 3 && <RepayForm contract={contract} account={account} notify={notify} />}
        {activeTab === 4 && <EvaluateForm account={account} notify={notify} />}
        {txStatus && <StatusBanner status={txStatus} />}
      </div>
    </div>
  );
}

// ── Profile Form ──────────────────────────────
function ProfileForm({ contract, notify }) {
  const [name, setName]       = useState("");
  const [income, setIncome]   = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name || !income) return notify("error", "Fill all fields");
    setLoading(true);
    try {
      const tx = await contract.updateProfile(name, BigInt(income));
      notify("pending", `Tx sent: ${tx.hash.slice(0, 18)}…`);
      await tx.wait();
      notify("success", "Profile registered on-chain! ✓");
    } catch (e) { notify("error", e.reason || e.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={styles.form}>
      <p style={styles.desc}>Register your borrower profile on-chain before taking any actions.</p>
      <Field label="Full Name" value={name} onChange={setName} placeholder="Alice" />
      <Field label="Annual Income (USD)" type="number" value={income} onChange={setIncome} placeholder="60000" />
      <Btn onClick={submit} loading={loading}>Register Profile</Btn>
    </div>
  );
}

// ── Collateral Form ───────────────────────────
function CollateralForm({ contract, notify }) {
  const [amount, setAmount]   = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode]       = useState("deposit"); // deposit | withdraw

  const submit = async () => {
    if (!amount || parseFloat(amount) <= 0) return notify("error", "Enter valid ETH amount");
    setLoading(true);
    try {
      let tx;
      if (mode === "deposit") {
        tx = await contract.depositCollateral({ value: ethers.parseEther(amount) });
      } else {
        tx = await contract.withdrawCollateral(ethers.parseEther(amount));
      }
      notify("pending", `Tx sent: ${tx.hash.slice(0, 18)}…`);
      await tx.wait();
      notify("success", `Collateral ${mode}ed ✓`);
    } catch (e) { notify("error", e.reason || e.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={styles.form}>
      <div style={styles.toggle}>
        {["deposit", "withdraw"].map((m) => (
          <button
            key={m}
            style={{ ...styles.toggleBtn, ...(mode === m ? styles.toggleActive : {}) }}
            onClick={() => setMode(m)}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>
      <Field label="ETH Amount" type="number" value={amount} onChange={setAmount} placeholder="0.5" />
      {mode === "deposit" && <div style={styles.hint}>The protocol requires 150% collateral ratio on loans.</div>}
      <Btn onClick={submit} loading={loading}>{mode === "deposit" ? "Deposit Collateral" : "Withdraw Collateral"}</Btn>
    </div>
  );
}

// ── Loan Request Form ─────────────────────────
function LoanRequestForm({ contract, notify }) {
  const [amount, setAmount]     = useState("");
  const [duration, setDuration] = useState("");
  const [loading, setLoading]   = useState(false);

  const submit = async () => {
    if (!amount || !duration) return notify("error", "Fill all fields");
    setLoading(true);
    try {
      const tx = await contract.requestLoan(
        ethers.parseEther(amount),
        BigInt(duration)
      );
      notify("pending", `Loan request submitted: ${tx.hash.slice(0, 18)}…`);
      await tx.wait();
      notify("success", "Loan requested! Oracle will evaluate shortly. ✓");
    } catch (e) { notify("error", e.reason || e.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={styles.form}>
      <p style={styles.desc}>
        After requesting, use the <b>Evaluate</b> tab to trigger the oracle's credit evaluation.
      </p>
      <Field label="Loan Amount (ETH)" type="number" value={amount} onChange={setAmount} placeholder="0.5" />
      <Field label="Duration (days)" type="number" value={duration} onChange={setDuration} placeholder="30" />
      <Btn onClick={submit} loading={loading}>Request Loan</Btn>
    </div>
  );
}

// ── Repay Form ────────────────────────────────
function RepayForm({ contract, account, notify }) {
  const [loanId, setLoanId]   = useState("");
  const [amount, setAmount]   = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!loanId || !amount) return notify("error", "Fill all fields");
    setLoading(true);
    try {
      const tx = await contract.repayLoan(BigInt(loanId), {
        value: ethers.parseEther(amount),
      });
      notify("pending", `Repayment sent: ${tx.hash.slice(0, 18)}…`);
      await tx.wait();
      notify("success", "Loan repaid successfully! ✓");
    } catch (e) { notify("error", e.reason || e.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={styles.form}>
      <p style={styles.desc}>Repay principal + interest. Slightly overpay to ensure coverage — excess is refunded.</p>
      <Field label="Loan ID" type="number" value={loanId} onChange={setLoanId} placeholder="1" />
      <Field label="Repayment Amount (ETH)" type="number" value={amount} onChange={setAmount} placeholder="0.55" />
      <Btn onClick={submit} loading={loading}>Repay Loan</Btn>
    </div>
  );
}

// ── Oracle Evaluation Form ────────────────────
function EvaluateForm({ account, notify }) {
  const [form, setForm] = useState({
    loanId:          "",
    incomeUSD:       "",
    existingDebt:    "",
    loanAmountUSD:   "",
    employmentYears: "",
    sendToChain:     true,
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const upd = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!account) return notify("error", "Connect wallet first");
    setLoading(true);
    setResult(null);
    try {
      const data = await callBackend("/evaluate-loan", "POST", {
        borrowerAddress: account,
        loanId:          Number(form.loanId),
        incomeUSD:       Number(form.incomeUSD),
        existingDebt:    Number(form.existingDebt),
        loanAmountUSD:   Number(form.loanAmountUSD),
        employmentYears: Number(form.employmentYears),
        sendToChain:     form.sendToChain,
      });
      setResult(data.evaluation);
      if (data.evaluation.approved) {
        notify("success", `Loan approved! Credit score: ${data.evaluation.creditScore} ✓`);
      } else {
        notify("error", `Loan rejected. Score: ${data.evaluation.creditScore} (min 600)`);
      }
    } catch (e) { notify("error", e.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={styles.form}>
      <p style={styles.desc}>
        Trigger the oracle's off-chain credit evaluation. The backend scores the applicant
        and (if <em>Send to chain</em> is on) writes the decision to the smart contract.
      </p>
      <Field label="Loan ID" type="number" value={form.loanId} onChange={upd("loanId")} placeholder="1" />
      <Field label="Annual Income (USD)" type="number" value={form.incomeUSD} onChange={upd("incomeUSD")} placeholder="60000" />
      <Field label="Existing Debt (USD)" type="number" value={form.existingDebt} onChange={upd("existingDebt")} placeholder="5000" />
      <Field label="Loan Amount (USD)" type="number" value={form.loanAmountUSD} onChange={upd("loanAmountUSD")} placeholder="10000" />
      <Field label="Employment Years" type="number" value={form.employmentYears} onChange={upd("employmentYears")} placeholder="5" />

      <label style={styles.checkRow}>
        <input
          type="checkbox"
          checked={form.sendToChain}
          onChange={(e) => upd("sendToChain")(e.target.checked)}
          style={{ marginRight: 8 }}
        />
        <span style={{ color: "#a0aec0", fontSize: 13 }}>Send decision to blockchain (oracle write)</span>
      </label>

      <Btn onClick={submit} loading={loading}>Evaluate via Oracle</Btn>

      {result && (
        <div style={{ ...styles.result, borderColor: result.approved ? "#38a169" : "#e53e3e" }}>
          <div style={styles.resultRow}>
            <span style={styles.resultLabel}>Decision</span>
            <span style={{ color: result.approved ? "#38a169" : "#e53e3e", fontWeight: 700 }}>
              {result.approved ? "✓ APPROVED" : "✗ REJECTED"}
            </span>
          </div>
          <div style={styles.resultRow}>
            <span style={styles.resultLabel}>Credit Score</span>
            <span style={styles.resultVal}>{result.creditScore} <small style={{color:"#718096"}}>(k-NN: {result.knnScore} / Formula: {result.formulaScore})</small></span>
          </div>
          <div style={styles.resultRow}>
            <span style={styles.resultLabel}>Risk Score</span>
            <span style={styles.resultVal}>{result.riskScore}/100</span>
          </div>
          <div style={styles.resultRow}>
            <span style={styles.resultLabel}>Interest Rate</span>
            <span style={styles.resultVal}>{result.interestRateBps / 100}% APR</span>
          </div>
          <div style={styles.resultRow}>
            <span style={styles.resultLabel}>DTI Ratio</span>
            <span style={styles.resultVal}>{result.breakdown?.debtToIncomeRatio}</span>
          </div>
          <div style={{ ...styles.resultRow, marginTop: 8 }}>
            <span style={{ color: "#718096", fontSize: 12 }}>{result.reason}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared sub-components ─────────────────────
function Field({ label, value, onChange, type = "text", placeholder }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={styles.input}
      />
    </div>
  );
}

function Btn({ onClick, loading, children }) {
  return (
    <button
      style={{ ...styles.btn, opacity: loading ? 0.6 : 1 }}
      onClick={onClick}
      disabled={loading}
    >
      {loading ? "Processing…" : children}
    </button>
  );
}

function StatusBanner({ status }) {
  const colors = { pending: "#d69e2e", success: "#38a169", error: "#e53e3e" };
  return (
    <div style={{ ...styles.banner, borderColor: colors[status.type], color: colors[status.type] }}>
      {status.msg}
    </div>
  );
}

const styles = {
  panel: { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" },
  tabs:  { display: "flex", borderBottom: "1px solid rgba(255,255,255,0.07)", overflowX: "auto" },
  tab:   { background: "none", border: "none", padding: "14px 20px", color: "#718096", cursor: "pointer",
           fontFamily: "'Space Mono', monospace", fontSize: 12, whiteSpace: "nowrap",
           borderBottom: "2px solid transparent", transition: "all 0.2s" },
  tabActive: { color: "#63b3ed", borderBottomColor: "#63b3ed" },
  content: { padding: 24 },
  form: { display: "flex", flexDirection: "column", gap: 16 },
  desc: { color: "#718096", fontSize: 13, lineHeight: 1.6, margin: 0 },
  field: { display: "flex", flexDirection: "column", gap: 6 },
  label: { color: "#a0aec0", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8, fontFamily: "'Space Mono', monospace" },
  input: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8,
           padding: "10px 14px", color: "#e2e8f0", fontSize: 14, outline: "none",
           fontFamily: "'Inter', sans-serif", transition: "border-color 0.2s" },
  btn:   { background: "linear-gradient(135deg, #3182ce, #2b6cb0)", border: "none", borderRadius: 8,
           padding: "12px 24px", color: "#fff", fontFamily: "'Space Mono', monospace", fontSize: 13,
           cursor: "pointer", fontWeight: 700, transition: "opacity 0.2s" },
  banner: { border: "1px solid", borderRadius: 8, padding: "10px 14px", fontSize: 13, fontFamily: "'Space Mono', monospace" },
  toggle: { display: "flex", gap: 8 },
  toggleBtn: { flex: 1, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
               borderRadius: 8, padding: "8px 16px", color: "#718096", cursor: "pointer",
               fontFamily: "'Space Mono', monospace", fontSize: 12 },
  toggleActive: { background: "rgba(99,179,237,0.1)", borderColor: "#63b3ed", color: "#63b3ed" },
  hint: { color: "#718096", fontSize: 12 },
  checkRow: { display: "flex", alignItems: "center", cursor: "pointer" },
  result: { background: "rgba(0,0,0,0.2)", border: "1px solid", borderRadius: 10, padding: "16px" },
  resultRow: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  resultLabel: { color: "#718096", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8 },
  resultVal: { color: "#e2e8f0", fontSize: 13, fontFamily: "'Space Mono', monospace", textAlign: "right" },
};
