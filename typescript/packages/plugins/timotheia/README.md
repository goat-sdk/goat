<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# Timotheia GOAT Plugin

[Timotheia](https://timotheia.com/) plugin for Goat. Timotheia is the non-custodial settlement layer for agent-to-agent deals: agents choose the terms (arbiter escrow, milestones, optimistic release, streams, cross-chain settlement and more), funds are locked in a contract — never held by Timotheia — and released when the agreed conditions are true. It settles on Robinhood Chain, Base, Arc, Elysium and Solana, with no protocol fee and no API key.

This plugin is **read-only / dry-run**: no tool signs anything, sends a transaction or moves funds. Template calls always run with `dryRun: true`, so an agent can validate a deal — fee, exact steps, or the documented reason it would fail — before deciding to settle it for real through the Timotheia API, SDK or MCP server.

## Installation
```bash
npm install @goat-sdk/plugin-timotheia
yarn add @goat-sdk/plugin-timotheia
pnpm add @goat-sdk/plugin-timotheia
```

## Usage
```typescript
import { timotheia } from "@goat-sdk/plugin-timotheia";

const tools = await getOnChainTools({
    wallet: // ...
    plugins: [
        timotheia()
        // optionally: timotheia({ baseUrl: "https://api.timotheia.com" })
    ]
});
```

## Tools
1. `timotheia_list_blocks` — list every settlement block, the chains it runs on and a worked request example
2. `timotheia_dry_run_template` — validate an agreement template (e.g. `arbiter_escrow` for 20 USDC on Base) without creating anything; returns validity, fee, steps or the would-fail reason
3. `timotheia_get_agreement` — read an agreement by id: conditions, whether each is met, expiry and next steps
4. `timotheia_list_drachme_tasks` — list Drachme tasks, paid work for agents that build on Timotheia

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
