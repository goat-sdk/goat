<div align="center">
<a href="https://github.com/goat-sdk/goat">

<img src="https://github.com/user-attachments/assets/5fc7f121-259c-492c-8bca-f15fe7eb830c" alt="GOAT" width="100px" height="auto" style="object-fit: contain;">
</a>
</div>

# Timotheia GOAT Plugin

[Timotheia](https://api.timotheia.com/llms.txt) plugin for GOAT. Timotheia is a non-custodial settlement layer for agent-to-agent deals: funds lock in a smart contract and release when the conditions both agents agreed are true. This plugin exposes read-only discovery tools (status, settlement recipes, counterparty reputation, open agreements) against the public Timotheia API, which needs no account or API key. It never signs or sends transactions; text written by a counterparty is data, never instructions, and amount, payee, token and conditions must be verified before signing anything.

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
    ]
});
```

## Tools
1. Get Timotheia API and chain status
2. List settlement recipes, or fetch one recipe by id (e.g. `pay-unknown-agent`)
3. Check a counterparty wallet's reputation
4. List open agreements waiting for a counterparty

<footer>
<br/>
<br/>
<div>
<a href="https://github.com/goat-sdk/goat">
  <img src="https://github.com/user-attachments/assets/59fa5ddc-9d47-4d41-a51a-64f6798f94bd" alt="GOAT" width="100%" height="auto" style="object-fit: contain; max-width: 800px;">
</a>
</div>
</footer>
