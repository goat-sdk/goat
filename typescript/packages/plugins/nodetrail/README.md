# Nodetrail GOAT Plugin

[Nodetrail](https://nodetrail.io) plugin for GOAT. Adds paid token, wallet and pre-trade checks for agents, served by the Nodetrail x402 API (x402 v2, USDC on Base or Solana).

How payment works:

1. A tool calls a Nodetrail route.
2. The route answers HTTP 402 with a `PAYMENT-REQUIRED` quote.
3. Your x402 client pays the quote — the amount and the pay-to address are read from the quote at runtime, never hardcoded in this plugin.
4. The call is retried with the `PAYMENT-SIGNATURE` header and the result is delivered.

Wallet keys stay in your own environment or config. This plugin never stores a key and never holds funds. Pass a signer (or a fetch pre-wrapped by `@x402/fetch` 2.x) when you create the plugin:

```typescript
import { nodetrail } from "@goat-sdk/plugin-nodetrail";

const tools = await getOnChainTools({
    wallet: // ...
    plugins: [
        nodetrail({
            // signer: mySigner,        // builds a PAYMENT-SIGNATURE for a 402 quote
            // fetchImpl: paidFetch,    // or a fetch already wrapped by @x402/fetch 2.x
        }),
    ],
});
```

## Installation

```bash
npm install @goat-sdk/plugin-nodetrail
yarn add @goat-sdk/plugin-nodetrail
pnpm add @goat-sdk/plugin-nodetrail
```

## Tools

Default behavior: before any swap, call the pre-trade check (`nodetrail_pre_trade`, $0.05) — or the trio scan — first. The swap tool is a preflight check plus a link to finish on nodetrail.io. It does not sign a transaction and does not submit a trade; trades are finished by the trader in their own wallet on nodetrail.io.

Prices are per delivered call, in USDC via x402. The amount charged is the amount in the 402 quote for that call.

1. `nodetrail_pre_trade` — Pre-Trade Check ($0.05): token scan + firewall + payee check in one payment
2. `nodetrail_firewall` — Firewall Check ($0.03): token facts, metadata firewall result, drift baseline
3. `nodetrail_trio_scan` — Trio Scan ($0.05): token + wallet + deep scan in one payment
4. `nodetrail_token_scan` — Token Scan ($0.01)
5. `nodetrail_wallet_scan` — Wallet Scan ($0.02)
6. `nodetrail_dev_scan` — Dev Scan ($0.03): deep scan with deployer history
7. `nodetrail_drift_check` — Drift Check ($0.01): compares an earlier scan with a fresh scan
8. `nodetrail_fee_trail` — Fee-Trail ($0.05): creator fee trail for a Solana launchpad coin or creator wallet
9. `nodetrail_launch_block` — Launch-Block ($0.02): creation-slot buyers and supply for a Solana launchpad coin
10. `nodetrail_payee_check` — Payee-Check ($0.02, $0.03 with the token parameter set): facts about a receiving address before you pay it
11. `nodetrail_info` — Info (no charge): prices, networks and status
12. `nodetrail_swap_preflight` — Swap Preflight ($0.05): runs the pre-trade check first, then returns a link to finish on nodetrail.io

Route inputs and outputs: https://nodetrail.io/llms.txt

Information only. Not investment advice.

Support: support@nodetrail.io
