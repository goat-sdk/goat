import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class GetMarketParameters extends createToolParameters(
    z.object({
        symbol: z
            .enum(["BTC", "ETH", "BNB", "SOL", "DOGE"])
            .describe("Perpetual market symbol on Ours.meme (BNB Chain, up to 50x leverage)"),
    }),
) {}

export class BuildOpenPositionParameters extends createToolParameters(
    z.object({
        symbol: z.enum(["BTC", "ETH", "BNB", "SOL", "DOGE"]).describe("Market symbol"),
        side: z.enum(["long", "short"]).describe("Position direction"),
        marginUsd: z.number().positive().describe("Collateral margin in USD"),
        leverage: z.number().min(1).max(50).describe("Leverage multiplier (1x - 50x)"),
        traderAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).describe("Trader EVM address on BNB Chain"),
    }),
) {}

export class GetLossMiningParameters extends createToolParameters(
    z.object({
        traderAddress: z
            .string()
            .regex(/^0x[a-fA-F0-9]{40}$/)
            .optional()
            .describe("Optional trader EVM address to query T+1 LossMining eligibility"),
    }),
) {}
