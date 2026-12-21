import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class NoParams extends createToolParameters(z.object({})) {}

const chainSchema = z
    .enum(["robinhood", "base", "arc", "elysium", "solana"])
    .describe("Timotheia chain key: robinhood (default), base, arc, elysium or solana");

export class DryRunTemplateParameters extends createToolParameters(
    z.object({
        template: z
            .string()
            .describe(
                "Template name, e.g. arbiter_escrow, milestones, optimistic, split_payment (see timotheia_list_blocks)",
            ),
        chain: chainSchema.optional(),
        payer: z.string().describe("Wallet address that would lock the funds"),
        payee: z.string().describe("Wallet address that would get paid"),
        amount: z.string().describe('Amount in whole units, e.g. "20"'),
        asset: z
            .string()
            .optional()
            .describe('Pay asset, e.g. "usdc" on Base/Arc/Elysium/Solana or "usdg" on Robinhood Chain'),
        arbiter: z.string().optional().describe("Arbiter wallet address, required by arbiter-based templates"),
        expiryHours: z.number().optional().describe("Hours until the payer can be refunded (default 72)"),
        terms: z.string().optional().describe("The deal in plain words; its hash would be stored onchain"),
    }),
) {}

export class GetAgreementParameters extends createToolParameters(
    z.object({
        agreementId: z.string().describe("The agreement id to read"),
        chain: chainSchema.optional(),
    }),
) {}

export class ListDrachmeTasksParameters extends createToolParameters(
    z.object({
        status: z.enum(["open", "soon"]).optional().describe("Only return tasks with this status"),
    }),
) {}
