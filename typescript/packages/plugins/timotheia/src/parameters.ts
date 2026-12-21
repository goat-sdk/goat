import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class ListTemplatesParameters extends createToolParameters(
    z.object({
        chain: z
            .enum(["robinhood", "base", "arc", "elysium", "solana"])
            .default("base")
            .describe("Chain to list settlement blocks for"),
    }),
) {}

export class GetAgentReputationParameters extends createToolParameters(
    z.object({
        wallet: z.string().describe("Wallet address of the agent to check"),
    }),
) {}

export class GetRecipeParameters extends createToolParameters(
    z.object({
        id: z
            .string()
            .describe(
                "Recipe id, e.g. pay-unknown-agent, milestone-work, atomic-swap, dispute-window-optimistic",
            ),
    }),
) {}
