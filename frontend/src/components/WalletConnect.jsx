// frontend/src/components/WalletConnect.jsx
import React from "react";
import { shortAddress } from "../utils/helpers";

export default function WalletConnect({ account, balance, chainId, connecting, error, onConnect }) {
  const isLocalnet = chainId === "31337" || chainId === "1337";

  return (
    <div style={styles.wrapper}>
      {account ? (
        <div style={styles.info}>
          <span style={styles.dot} />
          <div>
            <div style={styles.addr}>{shortAddress(account)}</div>
            <div style={styles.meta}>
              {parseFloat(balance).toFixed(3)} ETH
              {isLocalnet && <span style={styles.tag}>localhost</span>}
            </div>
          </div>
        </div>
      ) : (
        <button
          style={{ ...styles.btn, opacity: connecting ? 0.6 : 1 }}
          onClick={onConnect}
          disabled={connecting}
        >
          {connecting ? "Connecting…" : "Connect MetaMask"}
        </button>
      )}
      {error && <div style={styles.error}>{error}</div>}
    </div>
  );
}

const styles = {
  wrapper: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 },
  btn: {
    background: "linear-gradient(135deg, #f6851b, #e2761b)",
    border: "none", borderRadius: 8, padding: "10px 20px",
    color: "#fff", fontFamily: "'Space Mono', monospace", fontSize: 13,
    cursor: "pointer", fontWeight: 700, letterSpacing: 0.5,
    transition: "transform 0.15s",
  },
  info: { display: "flex", alignItems: "center", gap: 10,
    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10, padding: "8px 14px" },
  dot: { width: 8, height: 8, borderRadius: "50%", background: "#38a169",
    boxShadow: "0 0 8px #38a169" },
  addr: { fontFamily: "'Space Mono', monospace", fontSize: 13, color: "#e2e8f0" },
  meta: { fontSize: 11, color: "#718096", marginTop: 2, display: "flex", gap: 6, alignItems: "center" },
  tag: { background: "#2d3748", borderRadius: 4, padding: "1px 6px", color: "#a0aec0", fontSize: 10 },
  error: { color: "#fc8181", fontSize: 12, maxWidth: 300, textAlign: "right" },
};
