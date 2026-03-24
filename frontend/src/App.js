// frontend/src/App.js
import React, { useState } from "react";
import { useWeb3 }        from "./hooks/useWeb3";
import WalletConnect      from "./components/WalletConnect";
import Dashboard          from "./components/Dashboard";
import ActionPanel        from "./components/ActionPanel";

export default function App() {
  const { contract, account, chainId, balance, connecting, error, connect, refreshBalance } = useWeb3();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSuccess = () => {
    setRefreshKey((k) => k + 1);
    refreshBalance();
  };

  return (
    <div style={styles.root}>
      {/* Background grid */}
      <div style={styles.bg} />

      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>⬡</span>
          <div>
            <div style={styles.logoName}>LendChain</div>
            <div style={styles.logoSub}>Decentralized Lending Protocol</div>
          </div>
        </div>
        <WalletConnect
          account={account}
          balance={balance}
          chainId={chainId}
          connecting={connecting}
          error={error}
          onConnect={connect}
        />
      </header>

      {/* Main */}
      <main style={styles.main}>
        {!account ? (
          <div style={styles.hero}>
            <div style={styles.heroIcon}>⬡</div>
            <h1 style={styles.heroTitle}>Decentralized Lending</h1>
            <p style={styles.heroSub}>
              Deposit collateral · Get a credit score · Borrow ETH · Manage your position
            </p>
            <button style={styles.heroBtn} onClick={connect} disabled={connecting}>
              {connecting ? "Connecting…" : "Connect MetaMask to Start"}
            </button>
            <div style={styles.pillRow}>
              {["Collateral-backed Loans", "On-chain Credit Score", "k-NN Risk Engine", "Oracle Integration", "Health Factor Monitoring"].map((p) => (
                <span key={p} style={styles.pill}>{p}</span>
              ))}
            </div>
          </div>
        ) : (
          <div style={styles.grid}>
            <div style={styles.left}>
              <Dashboard contract={contract} account={account} refreshTrigger={refreshKey} />
            </div>
            <div style={styles.right}>
              <ActionPanel contract={contract} account={account} onSuccess={handleSuccess} />
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer style={styles.footer}>
        <span>LendChain — College Prototype · Solidity + Hardhat + Node.js + React</span>
        <span style={{ color: "#4a5568" }}>Health Factor = Collateral / Debt | Liquidation if HF &lt; 1</span>
      </footer>
    </div>
  );
}

const styles = {
  root: { minHeight: "100vh", fontFamily: "'Inter', sans-serif", color: "#e2e8f0", position: "relative" },
  bg: {
    position: "fixed", inset: 0, zIndex: 0,
    background: "radial-gradient(ellipse at 20% 20%, rgba(49,130,206,0.08) 0%, transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(99,179,237,0.05) 0%, transparent 60%)",
    backgroundImage: `linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)`,
    backgroundSize: "40px 40px",
    pointerEvents: "none",
  },
  header: {
    position: "relative", zIndex: 10,
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "20px 40px", borderBottom: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(8,12,20,0.8)", backdropFilter: "blur(12px)",
  },
  logo: { display: "flex", alignItems: "center", gap: 12 },
  logoIcon: { fontSize: 28, color: "#63b3ed", lineHeight: 1 },
  logoName: { fontFamily: "'Space Mono', monospace", fontSize: 18, fontWeight: 700, color: "#e2e8f0" },
  logoSub:  { fontSize: 11, color: "#4a5568", marginTop: 1 },
  main: { position: "relative", zIndex: 10, maxWidth: 1200, margin: "0 auto", padding: "40px 20px" },
  hero: { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "80px 20px", gap: 24 },
  heroIcon: { fontSize: 72, color: "#63b3ed", lineHeight: 1, filter: "drop-shadow(0 0 30px rgba(99,179,237,0.4))" },
  heroTitle: { fontFamily: "'Space Mono', monospace", fontSize: 42, fontWeight: 700, margin: 0,
    background: "linear-gradient(135deg, #e2e8f0, #63b3ed)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" },
  heroSub: { color: "#718096", fontSize: 16, maxWidth: 500, lineHeight: 1.7, margin: 0 },
  heroBtn: { background: "linear-gradient(135deg, #3182ce, #2b6cb0)", border: "none", borderRadius: 12,
             padding: "16px 40px", color: "#fff", fontFamily: "'Space Mono', monospace", fontSize: 14,
             cursor: "pointer", fontWeight: 700, letterSpacing: 0.5,
             boxShadow: "0 4px 24px rgba(49,130,206,0.3)" },
  pillRow: { display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 8 },
  pill: { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 20, padding: "4px 12px", fontSize: 12, color: "#718096" },
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 28, alignItems: "start" },
  left: {},
  right: {},
  footer: { position: "relative", zIndex: 10, textAlign: "center", padding: "24px 40px",
    borderTop: "1px solid rgba(255,255,255,0.05)", color: "#4a5568", fontSize: 11,
    display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
};
