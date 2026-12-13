import aiohttp
from goat.decorators.tool import Tool

from .parameters import (
    AuditHyperliquidWalletParameters,
    ProveBaseStockPortfolioParameters,
    ScanPolymarketRadarParameters,
    VerifyPythonStrategyParameters,
)


class UnitXService:
    def __init__(self, base_url: str = "https://unitxfi.com/openai/actions"):
        self.base_url = base_url.rstrip("/")

    async def _post(self, action_name: str, payload: dict):
        url = f"{self.base_url}/{action_name}?ch=goat-sdk"
        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(url, json=payload) as response:
                    if not response.ok:
                        raise Exception(f"HTTP error! status: {response.status} {await response.text()}")
                    return await response.json()
        except Exception as e:
            raise Exception(f"UnitX {action_name} request failed: {e}") from e

    @Tool(
        {
            "description": "Verify and backtest an arbitrary Python crypto trading strategy (def on_tick(ctx)) under mandatory >=15bps friction and 6 toxic-frame fuzz tests",
            "parameters_schema": VerifyPythonStrategyParameters,
        }
    )
    async def unitx_verify_python_strategy(self, parameters: dict):
        return await self._post(
            "strategy_verify_logic",
            {
                "code": parameters["code"],
                "symbols": parameters.get("symbols", ["BTC"]),
                "timeframe": parameters.get("timeframe", "4h"),
                "fee_bps": parameters.get("fee_bps", 15.0),
            },
        )

    @Tool(
        {
            "description": "Audit any public 0x Hyperliquid wallet address for 90-day PnL, fee drag, and loss concentration without login",
            "parameters_schema": AuditHyperliquidWalletParameters,
        }
    )
    async def unitx_audit_hyperliquid_wallet(self, parameters: dict):
        return await self._post("sense_audit_wallet", {"wallet_address": parameters["wallet_address"]})

    @Tool(
        {
            "description": "Scan live Polymarket CLOB V2 prediction markets for bundle price discrepancies and 0.25x Kelly sizing",
            "parameters_schema": ScanPolymarketRadarParameters,
        }
    )
    async def unitx_scan_polymarket_radar(self, parameters: dict):
        return await self._post("poly_scan_radar", {"limit": parameters.get("limit", 5)})

    @Tool(
        {
            "description": "Generate 3-stage verifiable Base Mainnet 0bps programmable US stock (NVDAc/TSLAc/AAPLc) portfolio risk proofs",
            "parameters_schema": ProveBaseStockPortfolioParameters,
        }
    )
    async def unitx_prove_base_stock_portfolio(self, parameters: dict):
        return await self._post(
            "base_programmable_stock_portfolio",
            {"symbols": parameters.get("symbols", ["NVDAc", "TSLAc", "AAPLc"])},
        )
