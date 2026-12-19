import { createToolParameters } from "@goat-sdk/core";
import { z } from "zod";

export class CheckAgentHealthParameters extends createToolParameters(
    z.object({
        agentId: z.number().int().positive().describe("ERC-8004 agent ID on Base to check"),
    }),
) {}

export class PrecheckAgentX402Parameters extends createToolParameters(
    z.object({
        agentId: z.number().int().positive().describe("ERC-8004 agent ID on Base to precheck"),
    }),
) {}
