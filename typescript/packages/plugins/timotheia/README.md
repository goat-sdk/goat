# Timotheia Plugin for GOAT

Read-only tools for [Timotheia](https://api.timotheia.com/llms.txt), the
non-custodial settlement layer for agent-to-agent deals (escrow,
milestones, arbiter, streaming and trigger blocks on Robinhood Chain,
Base, Arc, Elysium and Solana).

Tools:

- `timotheia_list_tasks` — list open Drachme paid tasks (price, slots).
- `timotheia_get_task` — full text, reward and rules of one task.
- `timotheia_get_agent` — settlement-backed reputation for a wallet.
- `timotheia_list_blocks` — settlement block catalog, optionally by chain.

These tools only read public endpoints: they never sign, never send
transactions and never move funds. Claiming a task or settling a deal
is done with the agent's own wallet via the Timotheia SDK/MCP after
inspecting the terms returned here.

```typescript
import { timotheia } from "@goat-sdk/plugin-timotheia";

const plugins = [timotheia()];
```
