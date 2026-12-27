import { useState } from "react";
import { createPublicClient, createWalletClient, custom, defineChain, getAddress, http, isAddress } from "viem";

type NetworkKey = "hardhat" | "sepolia";
type Eip1193 = { request(args: { method: string; params?: unknown[] }): Promise<unknown>; on?(event: string, listener: (...args: unknown[]) => void): void };
declare global { interface Window { ethereum?: Eip1193 } }
const hardhat = defineChain({ id: 31337, name: "Local Hardhat", nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } } });
const sepolia = defineChain({ id: 11155111, name: "Sepolia", nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: ["https://rpc.sepolia.org"] } }, blockExplorers: { default: { name: "Etherscan", url: "https://sepolia.etherscan.io" } } });
const networks = { hardhat, sepolia } as const;
const abi = [{ type: "function", name: "ping", stateMutability: "nonpayable", inputs: [], outputs: [] }] as const;
const addressKey = (network: NetworkKey) => `chainops-ping-address-${network}`;
const short = (value: string) => `${value.slice(0, 6)}…${value.slice(-4)}`;

type TxRow = { id: number; status: "pending" | "success" | "error"; hash?: string; message?: string };
export function App() {
  const [network, setNetwork] = useState<NetworkKey>("hardhat");
  const [addresses, setAddresses] = useState<Record<NetworkKey, string>>(() => ({ hardhat: localStorage.getItem(addressKey("hardhat")) ?? "", sepolia: localStorage.getItem(addressKey("sepolia")) ?? "" }));
  const [count, setCount] = useState("2");
  const [account, setAccount] = useState<`0x${string}` | null>(null);
  const [busy, setBusy] = useState(false);
  const [transactions, setTransactions] = useState<TxRow[]>([]);
  const [message, setMessage] = useState("");
  const chain = networks[network];
  const contractAddress = addresses[network].trim();

  function saveAddress(value: string) {
    setAddresses(current => ({ ...current, [network]: value }));
    localStorage.setItem(addressKey(network), value);
  }
  async function connect() {
    if (!window.ethereum) { setMessage("Install or enable a browser wallet such as MetaMask first."); return; }
    try {
      const found = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      setAccount(found[0] ? getAddress(found[0]) : null);
      setMessage(found[0] ? "Wallet connected." : "Wallet returned no account.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Wallet connection was cancelled."); }
  }
  async function ensureNetwork() {
    if (!window.ethereum) throw new Error("Connect a browser wallet first.");
    const wanted = `0x${chain.id.toString(16)}`;
    const current = await window.ethereum.request({ method: "eth_chainId" }) as string;
    if (current.toLowerCase() === wanted) return;
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: wanted }] });
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (network !== "hardhat" || code !== 4902) throw new Error(`Switch your wallet to ${chain.name} and try again.`);
      await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{ chainId: wanted, chainName: chain.name, nativeCurrency: chain.nativeCurrency, rpcUrls: ["http://127.0.0.1:8545"] }] });
    }
    const after = await window.ethereum.request({ method: "eth_chainId" }) as string;
    if (after.toLowerCase() !== wanted) throw new Error(`Wallet is still on chain ${parseInt(after, 16)}; expected ${chain.id}.`);
  }
  async function emit() {
    setMessage(""); setTransactions([]);
    if (!window.ethereum || !account) { setMessage("Connect your wallet first."); return; }
    if (!isAddress(contractAddress)) { setMessage("Enter a valid contract address for this network."); return; }
    const amount = Number(count);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10) { setMessage("Choose between 1 and 10 Ping transactions."); return; }
    setBusy(true);
    const rows = Array.from({ length: amount }, (_, id): TxRow => ({ id: id + 1, status: "pending" }));
    setTransactions(rows);
    try {
      await ensureNetwork();
      const address = getAddress(contractAddress);
      const publicClient = createPublicClient({ chain, transport: http(chain.rpcUrls.default.http[0]) });
      const code = await publicClient.getCode({ address });
      if (!code || code === "0x") throw new Error(network === "hardhat" ? "No contract code at this address on Local Hardhat. The node may have restarted; deploy MonitorDemo again and paste its new address." : "No contract code at this address on Sepolia. Check the address and selected network.");
      const walletClient = createWalletClient({ chain, transport: custom(window.ethereum) });
      const active = await walletClient.getAddresses();
      const sender = active[0];
      if (!sender) throw new Error("Wallet has no selected account.");
      setAccount(getAddress(sender));
      for (let i = 0; i < amount; i++) {
        try {
          const hash = await walletClient.writeContract({ address, abi, functionName: "ping", account: sender });
          setTransactions(current => current.map(row => row.id === i + 1 ? { ...row, hash } : row));
          const receipt = await publicClient.waitForTransactionReceipt({ hash });
          if (receipt.status !== "success") throw new Error("Transaction reverted.");
          setTransactions(current => current.map(row => row.id === i + 1 ? { ...row, status: "success" } : row));
        } catch (error) {
          setTransactions(current => current.map(row => row.id === i + 1 ? { ...row, status: "error", message: error instanceof Error ? error.message : "Transaction failed." } : row));
          break;
        }
      }
    } catch (error) { setTransactions(current => current.map(row => row.status === "pending" ? { ...row, status: "error", message: error instanceof Error ? error.message : "Could not send transaction." } : row)); }
    finally { setBusy(false); }
  }
  return <main className="shell"><header><div className="brand"><span className="mark">C</span><div><strong>ChainOps</strong><small>MONITOR PING · TEST APP</small></div></div><span className="pill">Wallet-signed</span></header>
    <section className="hero"><div><p className="eyebrow">EVENT EMITTER</p><h1>Send a Ping.<br/><em>Watch it arrive.</em></h1><p className="intro">Emit real <code>Ping(address,uint256)</code> events on a local or test network. ChainOps indexes and displays them.</p></div><div className="hero-icon">↗</div></section>
    <section className="panel"><div className="panel-title"><div><p className="eyebrow">01 / NETWORK</p><h2>Choose where to emit</h2></div><span className="chain-id">Chain ID {chain.id}</span></div>
      <div className="network-grid">{(["hardhat","sepolia"] as const).map(key => <button key={key} className={`network ${network===key?"selected":""}`} onClick={() => { setNetwork(key); setTransactions([]); setMessage(""); }}><span className="radio">{network===key?"●":"○"}</span><span><b>{key === "hardhat" ? "Local Hardhat" : "Sepolia"}</b><small>{key === "hardhat" ? "localhost · test ETH" : "Ethereum testnet · test ETH"}</small></span></button>)}</div>
      <label className="field-label" htmlFor="contract">Contract address <span>saved separately per network in this browser</span></label><input id="contract" className="input" spellCheck={false} placeholder="0x…" value={contractAddress} onChange={e => saveAddress(e.target.value)} />
      <div className="wallet-row"><div><span className={`dot ${account?"on":""}`}/><span>{account ? short(account) : "Wallet not connected"}</span></div><button className="button secondary" onClick={connect}>{account?"Reconnect wallet":"Connect wallet"}</button></div>
      <div className="divider"/><p className="eyebrow">02 / EMIT</p><label className="field-label" htmlFor="count">Number of Ping transactions</label><div className="emit-row"><input id="count" className="input count" type="number" min="1" max="10" value={count} onChange={e => setCount(e.target.value)}/><button className="button primary" disabled={busy} onClick={emit}>{busy?"Sending…":"Emit Ping events"}<span>↗</span></button></div>
      {message && <div className="notice" role="status">{message}</div>}
      {transactions.length>0 && <div className="tx-list"><div className="tx-head"><b>Transactions</b><small>{transactions.filter(t=>t.status==="success").length} / {transactions.length} confirmed</small></div>{transactions.map(tx=><div className="tx" key={tx.id}><span className={`state ${tx.status}`}>{tx.status}</span><span>Ping {tx.id}</span>{tx.hash?<a href={network==="sepolia"?`${sepolia.blockExplorers.default.url}/tx/${tx.hash}`:undefined} target="_blank" rel="noreferrer" title={tx.hash}>{short(tx.hash)} {network==="sepolia"?"↗":""}</a>:<small>{tx.message??"Waiting for wallet approval…"}</small>}</div>)}</div>}
    </section><footer><span>Only emits events · no private keys stored</span><span>Monitor with ChainOps Watcher</span></footer>
  </main>;
}

