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

## Tools

1. `sodax_get_supported_tokens`: lists the tokens SODAX can trade on a network (symbol, name, address, decimals). Defaults to the wallet's network; pass a SODAX chain key such as `solana` or `0xa4b1.arbitrum`, or `all`.
2. `sodax_get_quote`: quotes a trade from the wallet's network to a destination network, e.g. 10 USDC on Base to USDC on Solana. Tokens by symbol or address, amounts in whole units. Read-only.
3. `sodax_trade`: builds the trade intent through the SODAX API, sends an ERC20 approval first when the allowance is too low, sends the intent transaction from the wallet and hands it to SODAX for relaying. A solver then fills it on the destination network. The minimum output is the quote minus `slippageBps` (default 100 = 1%) and intents expire after 5 minutes. `destinationAddress` defaults to the wallet address for EVM destinations and is required for non-EVM destinations and Hedera.
4. `sodax_get_trade_status`: reports whether a trade is still in progress, `solved` (filled on the destination network) or `failed`, from the source transaction hash returned by `sodax_trade`.

Before sending anything, the plugin checks what the API built: each transaction must come from the wallet, the intent transaction must carry the expected native value, an approval may only approve the exact input amount of the input token to the contract that receives the intent transaction, and the returned intent must match the requested sender, recipient (for EVM destinations), input amount, minimum output, deadline and solver. If handing a sent trade to SODAX keeps failing, `sodax_trade` still returns the transaction hash and tells the agent not to trade again.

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
