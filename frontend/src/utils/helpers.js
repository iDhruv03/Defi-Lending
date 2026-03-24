// frontend/src/utils/helpers.js
import { ethers } from "ethers";

export const LOAN_STATUSES = ["None", "Pending", "Approved", "Rejected", "Repaid", "Liquidated"];
export const STATUS_COLORS = {
  None:       "#4a5568",
  Pending:    "#d69e2e",
  Approved:   "#38a169",
  Rejected:   "#e53e3e",
  Repaid:     "#3182ce",
  Liquidated: "#e53e3e",
};

export function formatEth(wei) {
  if (!wei) return "0";
  return parseFloat(ethers.formatEther(wei.toString())).toFixed(4);
}

export function formatTimestamp(ts) {
  if (!ts || ts === "0") return "—";
  return new Date(Number(ts) * 1000).toLocaleString();
}

export function shortAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatHF(hfWei) {
  if (!hfWei) return "∞";
  const val = Number(hfWei) / 1e18;
  if (val > 9999) return "∞";
  return val.toFixed(2);
}

export function hfColor(hf) {
  const val = Number(hf) / 1e18;
  if (val >= 1.5) return "#38a169";
  if (val >= 1.0) return "#d69e2e";
  return "#e53e3e";
}

export async function callBackend(endpoint, method = "GET", body = null) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body) opts.body = JSON.stringify(body);
  const res  = await fetch(`http://localhost:3001${endpoint}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Backend error");
  return data;
}
