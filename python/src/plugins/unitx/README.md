# GOAT SDK UnitX Plugin (`goat-sdk-plugin-unitx`)

Zero-API-key quantitative risk & cross-venue verification plugin for [GOAT SDK](https://ohmygoat.dev/), powered by [UnitX](https://unitxfi.com/capabilities).

## Tools Included (Read-Only, Zero Private Keys / Zero API Key Required)

- `unitx_verify_python_strategy`: Run UnitX 3-stage Zero-DSL Python strategy verification (L1 static lookahead check, L2 6-frame toxic market fuzz, L3 live Hyperliquid L1 candles with mandatory `>=15bps` friction) and receive `fix_hint` or a `code_sha256` 5-Line Risk Envelope.
- `unitx_audit_hyperliquid_wallet`: Audit any public `0x` Hyperliquid wallet address for 90-day PnL, fee drag, and loss concentration.
- `unitx_scan_polymarket_radar`: Scan live Polymarket CLOB V2 prediction markets for bundle discrepancies and `0.25x` Kelly sizing.
- `unitx_prove_base_stock_portfolio`: Build verifiable Base Mainnet (`chain_id: 8453`, `0bps` protocol fee) B20 tokenized US stock (`NVDAc`, `TSLAc`, `AAPLc`) portfolio proofs.

## Usage

```python
from goat_plugins.unitx import UnitXPluginOptions, unitx

plugin = unitx(UnitXPluginOptions())
```
