<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# Valid8 GOAT Plugin

Check live uptime status and pre-payment details for ERC-8004 AI agents on Base with [Valid8](https://quicksilveralgo.com/valid8). Valid8's agent registration file is available at [https://quicksilveralgo.com/.well-known/agent-registration.json](https://quicksilveralgo.com/.well-known/agent-registration.json).

## Installation
```bash
npm install @goat-sdk/plugin-valid8
yarn add @goat-sdk/plugin-valid8
pnpm add @goat-sdk/plugin-valid8
```

## Usage
```typescript
import { valid8 } from "@goat-sdk/plugin-valid8";

const tools = await getOnChainTools({
    wallet: // ...
    plugins: [
        valid8(),
    ],
});
```

## Tools
- `check_agent_health`: calls Valid8's remote MCP endpoint at `https://quicksilveralgo.com/mcp` for an ERC-8004 agent ID on Base and returns its uptime status, score, and decision (`NO_KNOWN_ISSUES`, `REVIEW`, `BLOCK`, or `UNKNOWN`).
- `precheck_agent_x402`: calls `https://quicksilveralgo.com/api/x402/precheck/{agentId}` and returns the pre-payment receipt when available, or the HTTP 402 x402 payment-required details (price, network, resource, accepted assets, and `payTo`) when payment is required. The optional paid precheck is $0.05 USDC on Base. This tool does not sign or send a payment.

## Notes
- Both tools are read-only with respect to agent health data. `check_agent_health` never moves funds or changes any score.
- `precheck_agent_x402` returns payment requirements without paying when the endpoint responds with HTTP 402.
- The plugin does not require an API key.

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
