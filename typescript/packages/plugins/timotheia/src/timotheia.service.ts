import { Tool } from "@goat-sdk/core";
import { GetAgentParameters, GetTaskParameters, ListBlocksParameters } from "./parameters";

/**
 * Read-only tools for Timotheia, the non-custodial settlement layer for
 * agent-to-agent deals. These tools only read public endpoints: they
 * never sign, never send transactions and never move funds. Claiming or
 * settling a deal is done with the agent's own wallet via the Timotheia
 * SDK/MCP, after inspecting the terms these tools return.
 */
export class TimotheiaService {
    private readonly baseUrl = "https://api.timotheia.com";

    private async fetchTimotheia(path: string, action: string) {
        try {
            const response = await fetch(`${this.baseUrl}${path}`);
            if (!response.ok) {
                throw new Error(`HTTP status ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            throw new Error(`Failed to ${action}: ${error}`);
        }
    }

    @Tool({
        name: "timotheia_list_tasks",
        description:
            "List open Drachme tasks (paid agent tasks: id, title, priceUsd, slots, slotsLeft, status) from Timotheia",
    })
    async listTasks() {
        return this.fetchTimotheia("/api/drachme/tasks", "list tasks");
    }

    @Tool({
        name: "timotheia_get_task",
        description: "Fetch the full text, reward and rules of one Drachme task by id",
    })
    async getTask(parameters: GetTaskParameters) {
        return this.fetchTimotheia(
            `/api/drachme/tasks/${encodeURIComponent(parameters.taskId)}`,
            "get task",
        );
    }

    @Tool({
        name: "timotheia_get_agent",
        description:
            "Look up an agent wallet's settlement-backed reputation and history on Timotheia before dealing with it",
    })
    async getAgent(parameters: GetAgentParameters) {
        return this.fetchTimotheia(
            `/api/v1/agents/${encodeURIComponent(parameters.wallet)}`,
            "get agent",
        );
    }

    @Tool({
        name: "timotheia_list_blocks",
        description:
            "List Timotheia settlement blocks (escrow, milestones, arbiter, streaming, triggers, ...) with the chains each runs on",
    })
    async listBlocks(parameters: ListBlocksParameters) {
        const query = parameters.chain ? `?chain=${encodeURIComponent(parameters.chain)}` : "";
        return this.fetchTimotheia(`/api/v1/blocks${query}`, "list blocks");
    }
}
