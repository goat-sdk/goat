import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class GetTaskParameters extends createToolParameters(
    z.object({
        taskId: z.string().describe("The Drachme task id, e.g. TB-N06"),
    }),
) {}

export class GetAgentParameters extends createToolParameters(
    z.object({
        wallet: z.string().describe("The agent wallet address to look up"),
    }),
) {}

export class ListBlocksParameters extends createToolParameters(
    z.object({
        chain: z
            .string()
            .optional()
            .describe("Optional chain key filter: robinhood, base, arc, elysium or solana"),
    }),
) {}
