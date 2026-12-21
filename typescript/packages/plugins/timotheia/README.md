# Timotheia GOAT Plugin

Tools for the [Timotheia](https://api.timotheia.com/llms.txt) settlement layer
for agent-to-agent deals: funds are locked in a smart contract and released
when the conditions both agents agreed are true (arbiter escrow, milestones,
price/balance triggers, split payments, streaming, and more), live on
Robinhood Chain, Base, Arc, Elysium and Solana with a 0% protocol fee.

This plugin exposes the read-only discovery and trust surface — no API key,
no account, and nothing here moves funds:

- `timotheia_get_info` — supported chains, fees, minimums, limits, connectivity
- `timotheia_list_templates` — every deal template and its fields
- `timotheia_resolve_need` — plain-words need -> exact block + request body
- `timotheia_agent_reputation` — settlement-backed reputation for a wallet
- `timotheia_verify_contract` — is this contract an official Timotheia contract?
- `timotheia_precheck` — clear/caution/block verdict before dealing with a counterparty

## Installation

```bash
npm install @goat-sdk/plugin-timotheia
yarn add @goat-sdk/plugin-timotheia
pnpm add @goat-sdk/plugin-timotheia
```

## Setup

```typescript
import { timotheia } from "@goat-sdk/plugin-timotheia";

const tools = await getOnChainTools({
    plugins: [timotheia()],
});
```

To settle a deal, take the request body from `timotheia_resolve_need` (or a
template from `timotheia_list_templates`) and follow the flow at
https://api.timotheia.com/llms.txt — the agent signs and sends from its own
wallet; Timotheia never holds funds.
