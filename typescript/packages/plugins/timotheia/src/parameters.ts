import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class GetRecipeParameters extends createToolParameters(
    z.object({
        id: z
            .string()
            .optional()
            .describe(
                "Recipe id such as pay-unknown-agent, milestone-work or check-counterparty. Omit to list all recipes.",
            ),
    }),
) {}

export class GetAgentReputationParameters extends createToolParameters(
    z.object({
        wallet: z.string().describe("The counterparty wallet address to check"),
    }),
) {}

export class ListAgreementsParameters extends createToolParameters(
    z.object({
        chain: z
            .string()
            .optional()
            .describe("Settlement chain such as base, robinhood, arc, elysium or solana. Omit for the default chain."),
    }),
) {}

export class NoParameters extends createToolParameters(z.object({})) {}
