import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class SearchMarketsParameters extends createToolParameters(
    z.object({
        query: z.string().optional().describe("Words to search for in market titles, e.g. 'bitcoin'"),
        category: z.string().optional().describe("Only markets in this category, e.g. 'Crypto', 'Politics', 'Sports'"),
        limit: z.number().int().min(1).max(100).optional().describe("Maximum number of markets (1-100, default 10)"),
    }),
) {}

export class ListEventsParameters extends createToolParameters(
    z.object({
        limit: z.number().int().min(1).max(100).optional().describe("Maximum number of events (1-100, default 10)"),
    }),
) {}

export class MarketIdParameters extends createToolParameters(
    z.object({
        marketId: z.string().min(1).describe("The market id, e.g. 'btc-200000-hit-2026'"),
    }),
) {}

export class PriceHistoryParameters extends createToolParameters(
    z.object({
        marketId: z.string().min(1).describe("The market id"),
        range: z.enum(["1h", "6h", "1d", "7d", "30d", "90d"]).optional().describe("History window (default 1d)"),
    }),
) {}

export class EmptyParameters extends createToolParameters(z.object({})) {}

export class PlaceLimitOrderParameters extends createToolParameters(
    z.object({
        marketId: z.string().min(1).describe("The market id"),
        outcome: z.enum(["yes", "no"]).describe("The outcome to trade"),
        side: z.enum(["buy", "sell"]).describe("'buy' to buy shares of the outcome, 'sell' to sell shares you hold"),
        size: z.number().positive().describe("Number of shares"),
        price: z
            .number()
            .min(0.0001)
            .max(0.9999)
            .describe("Limit price in USDT per share; 0.01 steps between 0.04 and 0.96, 0.001 steps outside"),
        postOnly: z.boolean().optional().describe("Rest on the book only; reject instead of trading immediately"),
    }),
) {}

export class CancelOrderParameters extends createToolParameters(
    z.object({
        orderId: z.string().min(1).describe("The order id returned when the order was placed"),
    }),
) {}
