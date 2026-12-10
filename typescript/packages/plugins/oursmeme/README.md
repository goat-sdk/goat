<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# OursMeme GOAT Plugin

Discover and trade Pyth-powered perpetual markets and manage zero-lockup liquidity on [OursMeme](https://ours.meme) (BNB Smart Chain).

Supports 11 real-time Pyth Network oracle feeds (`BTC`, `ETH`, `XAU`, `XAG`, `BNB`, `SOL`, `XRP`, `DOGE`, `HYPE`, `TRX`, `PYTH`), `0.02%` (`2 bps`) OI-balancing fees / `0.035%` (`3.5 bps`) standard fees (`0%` profit haircut), non-custodial unsigned EVM transaction building, and optional `SubaccountRouter` delegated session keys.

## Installation
```bash
npm install @goat-sdk/plugin-oursmeme
yarn add @goat-sdk/plugin-oursmeme
pnpm add @goat-sdk/plugin-oursmeme
```

## Usage
```typescript
import { oursmeme } from "@goat-sdk/plugin-oursmeme";

const tools = await getOnChainTools({
    wallet: // EVMWalletClient on BNB Smart Chain (chainId 56 or Testnet 97)
    plugins: [
        oursmeme({
            // Default sandbox targets BNB Chain Testnet (chainId: 97)
            apiBaseUrl: process.env.OURSMEME_API_URL ?? "https://devapi.ours.meme",
        }),
    ],
});
```

## Tools
* `oursmeme_list_markets` - List Pyth perpetual markets on BNB Chain with OI skew (`0.02%` minority-side open / majority-side close fee indicator) and funding rates
* `oursmeme_get_market` - Fetch full market details, contract addresses, and live on-chain Pyth bid/ask quotes
* `oursmeme_get_account` - Inspect open perpetual positions, LP shares, and Coin-Days USDC dividends for an account
* `oursmeme_open_position` - Open a long or short perpetual position (or return unsigned EVM steps in `dryRun` mode)
* `oursmeme_close_position` - Close a full or partial perpetual position
* `oursmeme_deposit_lp` - Deposit USDC or meme tokens into a market's zero-lockup GM/MLV liquidity pool

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
