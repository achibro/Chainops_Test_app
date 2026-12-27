# ChainOps Monitor Ping Demo

A small separate React + TypeScript Web3 page for sending `Ping(address,uint256)` transactions to the `MonitorDemo` contract. The ABI and write function were checked against `contracts/MonitorDemo.sol`: `ping()` increments `count` and emits `Ping(msg.sender, count)`.

The UI can emit 1–10 separate transactions on Local Hardhat (31337) or Sepolia (11155111). Contract addresses are stored separately in browser local storage per network. A browser wallet signs every transaction; no private keys, seed phrases, or provider API keys are used. Sepolia transactions link to Etherscan. The app emits events only; ChainOps Watcher indexes them.

## Run

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite. Use a wallet with the selected network configured. Local Hardhat RPC is `http://127.0.0.1:8545`. When the local node restarts, deploy `MonitorDemo` again and paste the new address.

```powershell
npm run build
```
