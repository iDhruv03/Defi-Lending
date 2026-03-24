// frontend/src/components/Dashboard.jsx
import React, { useEffect, useState, useCallback } from "react";
import { ethers } from "ethers";
import { formatEth, formatHF, hfColor, LOAN_STATUSES, STATUS_COLORS } from "../utils/helpers";

export default function Dashboard({ contract, account, refreshTrigger }) {
  const [stats, setStats]   = useState(null);
  const [loans, setLoans]   = useState([]);
  const [loading, setLoading] = useState(false);

  const fetch = useCallback(async () => {
    if (!contract || !account) return;
    setLoading(true);
    try {
      const [collateral, debt, hf, loanIds] = await Promise.all([
        contract.collateralBalance(account),
        contract.debtBalance(account),
        contract.getHealthFactor(account),
        contract.getUserLoans(account),
      ]);

      setStats({
        collateral: collateral.toString(),
        debt:       debt.toString(),
        hf:         hf.toString(),
      });

      const loanData = await Promise.all(
        loanIds.map((id) => contract.getLoan(id))
      );
      setLoans(loanData);
    } catch (e) {
      console.error("Dashboard fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, [contract, account]);

  useEffect(() => { fetch(); }, [fetch, refreshTrigger]);

  if (!account) return null;

  return (
    <div style={styles.section}>
      <h2 style={styles.heading}>Your Position</h2>
      {loading ? (
        <div style={styles.loading}>Loading…</div>
      ) : stats ? (
        <>
          <div style={styles.grid}>
            <StatCard label="Collateral" value={`${formatEth(stats.collateral)} ETH`} color="#4299e1" />
            <StatCard label="Debt"       value={`${formatEth(stats.debt)} ETH`}       color="#fc8181" />
            <StatCard
              label="Health Factor"
              value={formatHF(stats.hf)}
              color={hfColor(stats.hf)}
              sub={Number(stats.hf) / 1e18 < 1 ? "⚠ At risk of liquidation" : ""}
            />
          </div>

          {loans.length > 0 && (
            <>
              <h3 style={styles.subheading}>Your Loans</h3>
              <div style={styles.loanList}>
                {loans.map((loan) => {
                  const status = LOAN_STATUSES[Number(loan.status)];
                  return (
                    <div key={loan.id.toString()} style={styles.loanCard}>
                      <div style={styles.loanRow}>
                        <span style={styles.loanId}>Loan #{loan.id.toString()}</span>
                        <span style={{ ...styles.badge, background: STATUS_COLORS[status] }}>
                          {status}
                        </span>
                      </div>
                      <div style={styles.loanDetails}>
                        <Detail label="Amount"     value={`${formatEth(loan.loanAmountWei)} ETH`} />
                        <Detail label="Collateral" value={`${formatEth(loan.collateralWei)} ETH`} />
                        <Detail label="Rate"       value={`${Number(loan.interestRate) / 100}% APR`} />
                        <Detail label="Risk Score" value={loan.riskScore.toString()} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

function StatCard({ label, value, color, sub }) {
  return (
    <div style={{ ...styles.card, borderColor: color + "33" }}>
      <div style={{ ...styles.cardValue, color }}>{value}</div>
      <div style={styles.cardLabel}>{label}</div>
      {sub && <div style={styles.cardSub}>{sub}</div>}
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div style={styles.detail}>
      <span style={styles.detailLabel}>{label}</span>
      <span style={styles.detailValue}>{value}</span>
    </div>
  );
}

const styles = {
  section: { marginBottom: 36 },
  heading: { fontFamily: "'Space Mono', monospace", color: "#e2e8f0", fontSize: 18, marginBottom: 16, fontWeight: 700 },
  subheading: { fontFamily: "'Space Mono', monospace", color: "#a0aec0", fontSize: 14, marginBottom: 12, marginTop: 24 },
  loading: { color: "#718096", fontFamily: "'Space Mono', monospace", fontSize: 13 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14 },
  card: {
    background: "rgba(255,255,255,0.03)", border: "1px solid",
    borderRadius: 12, padding: "18px 20px",
  },
  cardValue: { fontFamily: "'Space Mono', monospace", fontSize: 22, fontWeight: 700, marginBottom: 4 },
  cardLabel: { color: "#718096", fontSize: 12, textTransform: "uppercase", letterSpacing: 1 },
  cardSub:   { color: "#fc8181", fontSize: 11, marginTop: 6 },
  loanList:  { display: "flex", flexDirection: "column", gap: 10 },
  loanCard:  { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 10, padding: "14px 18px" },
  loanRow:   { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  loanId:    { fontFamily: "'Space Mono', monospace", color: "#e2e8f0", fontSize: 13 },
  badge:     { borderRadius: 6, padding: "3px 10px", fontSize: 11, color: "#fff", fontWeight: 600 },
  loanDetails: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 },
  detail:    { display: "flex", flexDirection: "column", gap: 2 },
  detailLabel: { color: "#718096", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  detailValue: { color: "#cbd5e0", fontSize: 13, fontFamily: "'Space Mono', monospace" },
};
