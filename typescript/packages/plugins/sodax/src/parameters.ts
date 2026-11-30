import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

const amountSchema = z
    .string()
    .regex(/^\d+(\.\d+)?$/, "Amount must be a positive decimal number, e.g. '10' or '0.5'")
    .refine((val) => /[1-9]/.test(val), "Amount must be greater than zero")
    .describe("The amount of the input token to trade, in whole units (e.g. '10' for 10 USDC)");

export const getSupportedTokensParametersSchema = z.object({
    chainKey: z
        .string()
        .optional()
        .describe(
            "SODAX chain key to list tokens for (e.g. '0x2105.base', '0xa4b1.arbitrum', 'solana', 'sonic'). Use 'all' to list every network. Defaults to the wallet's current network",
        ),
});

export class GetSupportedTokensParameters extends createToolParameters(getSupportedTokensParametersSchema) {}

export const getQuoteParametersSchema = z.object({
    inputToken: z
        .string()
        .describe(
            "Symbol or address of the token to sell on the wallet's current network (e.g. 'USDC' or '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'). Use 0x0000000000000000000000000000000000000000 or the native symbol (e.g. 'ETH') for the native asset",
        ),
    outputToken: z
        .string()
        .describe(
            "Symbol or address of the token to receive on the destination network (e.g. 'USDC' or 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')",
        ),
    destinationChainKey: z
        .string()
        .optional()
        .describe(
            "SODAX chain key of the destination network (e.g. 'solana', '0xa4b1.arbitrum', 'sonic'). Defaults to the wallet's current network",
        ),
    amount: amountSchema,
});

export class GetQuoteParameters extends createToolParameters(getQuoteParametersSchema) {}

export const tradeParametersSchema = getQuoteParametersSchema.extend({
    destinationAddress: z
        .string()
        .optional()
        .describe(
            "Recipient address on the destination network. Required when the destination is not an EVM network (e.g. a Solana address). Defaults to the wallet address for EVM destinations",
        ),
    slippageBps: z
        .number()
        .int()
        .min(0)
        .max(5000)
        .optional()
        .describe("Maximum slippage in basis points, where 100 = 1% (default: 100)"),
});

export class TradeParameters extends createToolParameters(tradeParametersSchema) {}

export const getTradeStatusParametersSchema = z.object({
    txHash: z
        .string()
        .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid transaction hash")
        .describe("Hash of the source-network transaction that created the trade intent"),
    sourceChainKey: z
        .string()
        .optional()
        .describe("SODAX chain key of the network the trade was created on. Defaults to the wallet's current network"),
});

export class GetTradeStatusParameters extends createToolParameters(getTradeStatusParametersSchema) {}
