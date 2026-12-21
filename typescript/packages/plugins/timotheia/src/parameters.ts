import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

const chain = z
    .enum(["robinhood", "base", "arc", "elysium", "solana"])
    .optional()
    .describe("Timotheia chain key: robinhood (default), base, arc, elysium or solana");

export class NoParams extends createToolParameters(z.object({})) {}

export class ResolveNeedParameters extends createToolParameters(
    z.object({
        need: z
            .string()
            .describe("The settlement need in plain words, e.g. 'pay 0xB 5 USDC, 0xC confirms, I can object 24h'"),
        chain,
    }),
) {}

export class AgentReputationParameters extends createToolParameters(
    z.object({
        wallet: z.string().describe("Wallet address (or linked NEAR account) to check settlement reputation for"),
    }),
) {}

export class VerifyContractParameters extends createToolParameters(
    z.object({
        address: z.string().describe("Contract address or program id to check against the official Timotheia list"),
        chain,
    }),
) {}

export class PrecheckParameters extends createToolParameters(
    z.object({
        counterparty: z.string().describe("Counterparty wallet address to check before dealing"),
        contract: z.string().describe("Contract address the counterparty wants you to fund"),
        chain,
    }),
) {}
