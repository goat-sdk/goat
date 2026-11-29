<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# agentshield.live GOAT Plugin

Pre-payment checks from [agentshield.live](https://agentshield.live) for GOAT agents. Each check is one HTTP request, paid per call with USDC on Base through [x402](https://www.x402.org/) from the agent's EVM wallet. No API key.

## Installation
```bash
npm install @goat-sdk/plugin-agentshield
yarn add @goat-sdk/plugin-agentshield
pnpm add @goat-sdk/plugin-agentshield
```

## Usage
```typescript
import { agentshield } from "@goat-sdk/plugin-agentshield";

const tools = await getOnChainTools({
    wallet: viem(walletClient), // Base mainnet, holds a little USDC
    plugins: [
        agentshield({ maxPaymentUsdc: 0.05 }), // hard cap per payment
    ],
});
```

Options: `maxPaymentUsdc` (default `0.05`), `agentRef` (value of the `x-agent-ref` header, default `"goat"`).

## Tools
1. `agentshield_payee_check` (`POST /payee`, 0.05 USDC): company register, EU VIES or GLEIF lookup, legal name match and IBAN format. Returns `decision` (`proceed` or `review`), `failed`, `legal_name`, `name_match`.
2. `agentshield_transfer_check` (`POST /transfer`, 0.02 USDC): IBAN checksum and national format, BIC, amount, currency. Returns `ok` and `failed`.
3. `agentshield_invoice_check` (`POST /invoice`, 0.03 USDC): net, VAT and gross consistency and the country standard VAT rate. Returns `ok` and `failed`.

## Limits
- The payee check is not a sanctions screen and does not prove who holds a bank account.
- Unknown or incomplete input gets an unpaid 404 (`X-AgentShield-Retryable: false`). The tool returns `charged: false` and nothing is signed.
- Payments are only made on Base mainnet (`eip155:8453`).

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
