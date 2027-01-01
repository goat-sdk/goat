# @goat-sdk/plugin-ours

GOAT plugin for **Ours.meme** — BNB Smart Chain (Chain ID 56) 50x Pyth-backed perpetuals, T+1 LossMining, and non-custodial 56-tool MCP integration (`https://api.ours.meme/api/mcp`).

## Features

- **Market & Price Queries**: Fetch live Pyth-backed perpetual market specs, mark prices, and funding parameters for supported BNB Chain markets (`BTC`, `ETH`, `BNB`, `SOL`, `DOGE`).
- **T+1 LossMining Status**: Query epoch LossMining pool parameters and settlement status.
- **Non-Custodial MCP Bridge**: Build unsigned EIP-712 / calldata payloads via the Ours 56-tool MCP endpoint (`https://api.ours.meme/api/mcp`) so agents never expose private keys.

## Installation

```bash
npm install @goat-sdk/plugin-ours
```

## Usage

```typescript
import { ours } from "@goat-sdk/plugin-ours";

const plugin = ours({
    mcpUrl: "https://api.ours.meme/api/mcp",
});
```

## Links

- Website: https://ours.meme
- GitHub: https://github.com/oursmemeg-dev
- Mainnet MCP Endpoint (default): https://api.ours.meme/api/mcp
- Testnet Sandbox MCP Endpoint (optional `mcpUrl`): https://devapi.ours.meme/api/mcp
