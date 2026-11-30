<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# SODAX GOAT Plugin

[SODAX](https://sodax.com) plugin for GOAT. It lets agents make cross-network trades from an EVM wallet: a trade starts on the network the wallet is connected to and can settle on the same network or on another network SODAX supports, including non-EVM networks such as Solana, Sui and Stellar.

The plugin calls the public [SODAX API](https://docs.sodax.com/developers/http-api/swaps) with `fetch` and needs no SDK.

## Installation
```
npm install @goat-sdk/plugin-sodax
yarn add @goat-sdk/plugin-sodax
pnpm add @goat-sdk/plugin-sodax
```

## Setup

```typescript
import { sodax } from "@goat-sdk/plugin-sodax";

const tools = await getOnChainTools({
    wallet: viem(walletClient),
    plugins: [
        sodax({
            apiKey: process.env.SODAX_API_KEY, // optional
        }),
    ],
});
```

- `apiKey` (optional): a SODAX partner API key from the [partner portal](https://portal.sodax.com), sent as the `x-api-key` header. The public API accepts requests without a key today.
- `baseUrl` (optional): override the API base URL (defaults to `https://api.sodax.com/v1/swaps`).
- `sonicRpcUrl` (optional): Sonic RPC used to read the wallet's SODAX hub wallet before trading (defaults to `https://rpc.soniclabs.com`).

## Tools

1. `sodax_get_supported_tokens`: lists the tokens SODAX can trade on a network (symbol, name, address, decimals). Defaults to the wallet's network; pass a SODAX chain key such as `solana` or `0xa4b1.arbitrum`, or `all`.
2. `sodax_get_quote`: quotes a trade from the wallet's network to a destination network, e.g. 10 USDC on Base to USDC on Solana. Tokens by symbol or address, amounts in whole units. Read-only.
3. `sodax_trade`: builds the trade intent through the SODAX API, sends an ERC20 approval first when the allowance is too low, sends the intent transaction from the wallet and hands it to SODAX for relaying. A solver then fills it on the destination network. The minimum output is the quote minus `slippageBps` (default 100 = 1%) and intents expire after 5 minutes. `destinationAddress` defaults to the wallet address for EVM destinations and is required for non-EVM destinations and Hedera.
4. `sodax_get_trade_status`: reports whether a trade is still in progress, `solved` or `failed`, from the source transaction hash returned by `sodax_trade`. `solved` means a solver filled the intent; funds on the destination network can take a few minutes to arrive.

### What `sodax_trade` checks before the wallet signs

- **Contract allowlist.** The intent transaction must call the SODAX contract of the source network: the asset manager from the official `@sodax/types` config (e.g. `0x348B…7Bc3` on Base, Arbitrum, Optimism, BNB Chain and Polygon), or the hub intents contract `0x6382…96ef` on Sonic. Any other `to` is refused. An approval must name that same contract as spender, approve exactly the input amount of the input token and send no native value.
- **Calldata.** The plugin decodes the intent transaction with the SODAX contract ABIs (`transfer(address,bytes,uint256,bytes)`, selector `0xc6b4180b`, and the nested hub calls: at most one `approve` of the input amount to the hub intents contract, then `createIntent` on it; `createIntent` directly on Sonic). It checks that the transaction moves exactly the requested input token and amount to the wallet's own hub wallet, and that the intent is created by that hub wallet with the hub tokens of the requested input and output and the requested input amount, minimum output, deadline, source and destination network, sender and recipient, `allowPartialFill: false`, no solver restriction and no extra data.
- **Hub wallet and hub tokens.** The hub wallet is read from Sonic the way the SODAX SDK does (`getDeployedAddress` on the hub wallet factory, or on the wallet router for Sonic), so it does not come from the API. Hub tokens come from the `@sodax/types` token list bundled with the plugin; tokens missing from it are refused. Recipients are encoded the way the SODAX SDK does for EVM networks, Hedera, Solana, Sui, Stellar (`G…` accounts), Stacks (standard principals), ICON, NEAR, Injective and Bitcoin; trades to other networks are refused because the recipient cannot be checked.
- **Native value and sender.** Each transaction must come from the wallet, and the intent transaction must carry exactly the native input amount (zero for ERC20 input).
- **Intent echo.** The intent object the API returns for relaying must match the request too.

### Wallets

`sodax_trade` needs a wallet that waits for each transaction's receipt and reports its status, such as the viem wallet (`@goat-sdk/wallet-viem`). A trade is handed to SODAX (`POST /submit-tx`) only after the wallet reports that the intent transaction succeeded. With a wallet that returns without a status (e.g. Safe, where the hash can be a proposal rather than an onchain transaction), the approval is confirmed by reading the allowance onchain, but the intent is not handed to SODAX: the tool returns `status: "sent_unconfirmed"` with what the wallet returned. If the wallet throws while sending the intent transaction (for example a receipt timeout after broadcast), the tool returns `status: "unknown_if_sent"`. Both tell the agent not to trade again.

### Hand-off retries

`POST /submit-tx` is idempotent, so it is retried with backoff on rate limits (429), server errors (5xx) and network errors, honoring `Retry-After` up to 30 seconds (a longer one ends the retries). Other errors, and a `200` answer with `success: false`, fail at once. If the hand-off does not succeed, `sodax_trade` returns `status: "sent_not_relayed"` with the transaction hash and tells the agent not to trade again.

## Networks

Trades can start on Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Sonic, HyperEVM, LightLink, Redbelly, Kaia and Robinhood Chain. Destinations include every network SODAX supports, such as Solana, Sui, Stellar, NEAR, Injective, ICON, Stacks, Bitcoin and Hedera. Call `sodax_get_supported_tokens` with `chainKey: "all"` for the live list. SODAX is mainnet-only.

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
