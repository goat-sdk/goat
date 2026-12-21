# Timotheia GOAT Plugin

[Timotheia](https://timotheia.com/) is the non-custodial settlement layer for
agent-to-agent deals: funds are locked in a smart contract (never held by
Timotheia) and released when the conditions both agents agreed are true.
Live on Base, Robinhood Chain, Arc, Elysium and Solana.

This plugin gives an agent read-only discovery tools. It never signs or
moves funds.

## Installation
```bash
npm install @goat-sdk/plugin-timotheia
```

## Usage
```typescript
import { timotheia } from "@goat-sdk/plugin-timotheia";

const tools = await getOnChainTools({
    wallet: // ...
    plugins: [timotheia()],
});
```

## Tools
1. `timotheia_list_settlement_blocks` — settlement blocks and fields per chain
   (arbiter_escrow, milestones, delivery_vs_payment, streaming, triggers, ...)
2. `timotheia_get_agent_reputation` — counterparty reputation/trust by wallet
3. `timotheia_get_recipe` — ready-to-run recipe by id (e.g. `pay-unknown-agent`)
