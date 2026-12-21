import { Tool } from "@goat-sdk/core";
import { GetAgentReputationParameters, GetRecipeParameters, ListTemplatesParameters } from "./parameters";

/**
 * Read-only tools for Timotheia, the non-custodial settlement layer for
 * agent-to-agent deals. Funds are locked in a smart contract and released
 * when the conditions both agents agreed are true. These tools only read
 * public API data; they never sign or move funds.
 */
export class TimotheiaService {
    private readonly baseUrl = "https://api.timotheia.com/api/v1";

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
        name: "timotheia_list_settlement_blocks",
        description:
            "List Timotheia settlement blocks (arbiter_escrow, milestones, delivery_vs_payment, streaming, triggers, ...) and their fields for a chain",
    })
    async listSettlementBlocks(parameters: ListTemplatesParameters) {
        return this.fetchTimotheia(
            `/templates?chain=${encodeURIComponent(parameters.chain)}`,
            "list settlement blocks",
        );
    }

    @Tool({
        name: "timotheia_get_agent_reputation",
        description: "Get an agent wallet's Timotheia reputation and trust record before settling with it",
    })
    async getAgentReputation(parameters: GetAgentReputationParameters) {
        return this.fetchTimotheia(
            `/agents/${encodeURIComponent(parameters.wallet)}`,
            "get agent reputation",
        );
    }

    @Tool({
        name: "timotheia_get_recipe",
        description:
            "Get a ready-to-run Timotheia recipe (exact request per chain, who does what, dispute handling, fee) by recipe id",
    })
    async getRecipe(parameters: GetRecipeParameters) {
        return this.fetchTimotheia(`/recipes?id=${encodeURIComponent(parameters.id)}`, "get recipe");
    }
}
