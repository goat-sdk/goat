<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# PredictAsiaX GOAT Plugin

[PredictAsiaX](https://www.predictasiax.com/) plugin for GOAT. PredictAsiaX lists binary YES/NO prediction markets settled in USDT. A share of the winning outcome pays 1 USDT, so a price is the market's implied probability. The plugin reads markets with no key, and reads the balance and positions and places or cancels limit orders with an API key.

## Installation
```bash
npm install @goat-sdk/plugin-predictasiax
yarn add @goat-sdk/plugin-predictasiax
pnpm add @goat-sdk/plugin-predictasiax
```

## Usage
```typescript
import { predictasiax } from "@goat-sdk/plugin-predictasiax";

const tools = await getOnChainTools({
    wallet: // ...
    plugins: [
        predictasiax({
            apiKey: process.env.PAX_API_KEY, // sk_...; only needed for the account and order tools
            apiKeyId: process.env.PAX_API_KEY_ID, // optional api_... id; signs requests with HMAC-SHA256
        }),
    ],
});
```

API keys are created in the PredictAsiaX Builder Portal under Settings > API Keys. See the [authentication docs](https://docs.predictasiax.com/auth) and the [API reference](https://docs.predictasiax.com/openapi). Without `apiKeyId` the key is sent as a bearer token.

## Tools
1. Search markets (`predictasiax_search_markets`)
2. List events (`predictasiax_list_events`)
3. Get market (`predictasiax_get_market`)
4. Get order book, YES and NO (`predictasiax_get_order_book`)
5. Get probability history (`predictasiax_get_price_history`)
6. Get balance (`predictasiax_get_balance`)
7. Get positions (`predictasiax_get_positions`)
8. Place a limit order (`predictasiax_place_limit_order`)
9. Cancel an order (`predictasiax_cancel_order`)

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
