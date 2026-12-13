from typing import List

from pydantic import BaseModel, Field


class VerifyPythonStrategyParameters(BaseModel):
    code: str = Field(
        ...,
        description="Pure-compute Python strategy module defining def on_tick(ctx) -> list[Intent]",
    )
    symbols: List[str] = Field(
        default_factory=lambda: ["BTC"],
        description="Target symbols to test against (e.g. ['BTC', 'ETH'])",
    )
    timeframe: str = Field(
        default="4h",
        description="Candle timeframe: 1h, 4h, or 1d",
    )
    fee_bps: float = Field(
        default=15.0,
        ge=15.0,
        description="Mandatory one-way slippage and fee friction in basis points (>= 15.0)",
    )


class AuditHyperliquidWalletParameters(BaseModel):
    wallet_address: str = Field(
        ...,
        description="Public 0x EVM / Hyperliquid wallet address to audit for PnL and fee drag",
    )


class ScanPolymarketRadarParameters(BaseModel):
    limit: int = Field(
        default=5,
        ge=1,
        le=10,
        description="Maximum number of live Polymarket CLOB V2 dislocation candidates to return",
    )


class ProveBaseStockPortfolioParameters(BaseModel):
    symbols: List[str] = Field(
        default_factory=lambda: ["NVDAc", "TSLAc", "AAPLc"],
        description="Base Mainnet B20 tokenized US stock symbols",
    )
