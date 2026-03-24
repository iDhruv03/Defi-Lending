// frontend/src/hooks/useWeb3.js
import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";

const CONTRACT_ABI_PLACEHOLDER = []; // Will be loaded from abi/LendingProtocol.json

export function useWeb3() {
  const [provider, setProvider]     = useState(null);
  const [signer, setSigner]         = useState(null);
  const [contract, setContract]     = useState(null);
  const [account, setAccount]       = useState(null);
  const [chainId, setChainId]       = useState(null);
  const [balance, setBalance]       = useState("0");
  const [connecting, setConnecting] = useState(false);
  const [error, setError]           = useState(null);

  // Load ABI + address from deployment artifact
  const loadContractInfo = useCallback(async () => {
    try {
      const response = await fetch("/abi/LendingProtocol.json");
      if (!response.ok) throw new Error("ABI not found. Run deploy script first.");
      return await response.json();
    } catch (e) {
      setError(e.message);
      return null;
    }
  }, []);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setError("MetaMask not found. Please install it.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const web3Provider = new ethers.BrowserProvider(window.ethereum);
      await web3Provider.send("eth_requestAccounts", []);

      const web3Signer = await web3Provider.getSigner();
      const addr       = await web3Signer.getAddress();
      const network    = await web3Provider.getNetwork();
      const bal        = await web3Provider.getBalance(addr);

      const contractInfo = await loadContractInfo();
      let contractInstance = null;
      if (contractInfo) {
        contractInstance = new ethers.Contract(
          contractInfo.address,
          contractInfo.abi,
          web3Signer
        );
      }

      setProvider(web3Provider);
      setSigner(web3Signer);
      setAccount(addr);
      setChainId(network.chainId.toString());
      setBalance(ethers.formatEther(bal));
      setContract(contractInstance);
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  }, [loadContractInfo]);

  const refreshBalance = useCallback(async () => {
    if (!provider || !account) return;
    const bal = await provider.getBalance(account);
    setBalance(ethers.formatEther(bal));
  }, [provider, account]);

  // Listen for account/network changes
  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccountsChanged = () => connect();
    const handleChainChanged    = () => window.location.reload();
    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged",    handleChainChanged);
    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged",    handleChainChanged);
    };
  }, [connect]);

  return { provider, signer, contract, account, chainId, balance, connecting, error, connect, refreshBalance };
}
