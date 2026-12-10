import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class ListMarketsParameters extends createToolParameters(
    z.object({
        under: z
            .string()
            .optional()
            .describe(
                "Optional underlying Pyth asset ticker such as BTC, ETH, XAU, XAG, BNB, SOL, XRP, DOGE, HYPE, TRX, or PYTH",
            ),
        coinMargined: z
            .boolean()
            .default(false)
            .describe("Set true to query token-margined perpetual markets instead of USDC-margined markets"),
        limit: z.number().int().min(1).max(100).default(20).describe("Maximum number of markets to return"),
        officialOnly: z.boolean().default(false).describe("Set true to filter only official markets"),
    }),
) {}

export class GetMarketParameters extends createToolParameters(
    z.object({
        market: z
            .string()
            .describe("Market contract address, short slug, token address, or official underlying symbol (e.g. BTC)"),
    }),
) {}

export class GetAccountParameters extends createToolParameters(
    z.object({
        account: z
            .string()
            .optional()
            .describe("Optional EVM wallet address to inspect; defaults to the connected wallet address"),
    }),
) {}

export class OpenPositionParameters extends createToolParameters(
    z.object({
        market: z
            .string()
            .describe("Market contract address, short slug, token address, or official underlying symbol"),
        side: z.enum(["long", "short"]).describe("Position direction: 'long' or 'short'"),
        collateralUsdc: z
            .number()
            .min(10)
            .describe("Collateral value in USD (USDC amount for USDC-margined markets; minimum 10)"),
        leverage: z.number().min(1).max(1000).describe("Position leverage multiplier within the market limit"),
        slippagePct: z.number().min(0.01).max(10).default(0.3).describe("Maximum slippage percentage (default 0.3)"),
        limitPrice: z.number().positive().optional().describe("Optional trigger price for a limit open order"),
        takeProfit: z.number().positive().optional().describe("Optional take-profit trigger price"),
        stopLoss: z.number().positive().optional().describe("Optional stop-loss trigger price"),
        referralCode: z.string().optional().describe("Optional referral short code or bytes32 hex"),
        account: z
            .string()
            .optional()
            .describe(
                "Master account address when executing via a SubaccountRouter delegated agent wallet; defaults to walletClient.getAddress()",
            ),
        dryRun: z
            .boolean()
            .default(false)
            .describe("When true, returns unsigned EVM transaction steps without broadcasting"),
    }),
) {}

export class ClosePositionParameters extends createToolParameters(
    z.object({
        market: z
            .string()
            .describe("Market contract address, short slug, token address, or official underlying symbol"),
        side: z.enum(["long", "short"]).describe("Existing position side to close: 'long' or 'short'"),
        sizeUsd: z
            .number()
            .positive()
            .optional()
            .describe("Optional USD notional size to partially close; omit to close the entire position"),
        slippagePct: z.number().min(0.01).max(10).default(0.3).describe("Maximum slippage percentage (default 0.3)"),
        account: z
            .string()
            .optional()
            .describe("Master account address when executing via a SubaccountRouter delegated agent wallet"),
        dryRun: z
            .boolean()
            .default(false)
            .describe("When true, returns unsigned EVM transaction steps without broadcasting"),
    }),
) {}

export class DepositLpParameters extends createToolParameters(
    z.object({
        market: z
            .string()
            .describe("Market contract address, short slug, token address, or official underlying symbol"),
        usdc: z
            .number()
            .positive()
            .optional()
            .describe("USDC amount to deposit into a zero-lockup USDC-margined GM/MLV liquidity pool"),
        tokens: z
            .number()
            .positive()
            .optional()
            .describe("Token amount to deposit into a zero-lockup token-margined liquidity pool"),
        dryRun: z
            .boolean()
            .default(false)
            .describe("When true, returns unsigned EVM transaction steps without broadcasting"),
    }),
) {}
