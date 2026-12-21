import { Tool } from "@goat-sdk/core";
import { GetAgentReputationParameters, GetRecipeParameters, ListAgreementsParameters, NoParameters } from "./parameters";

export class TimotheiaService {
    private readonly baseUrl = "https://api.timotheia.com/api/v1";

    private async fetchTimotheia(url: string, action: string) {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP status ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            throw new Error(`Failed to ${action}: ${error}`);
        }
    }

    @Tool({
        name: "timotheia_get_status",
        description: "Get the health of the Timotheia settlement API and of each live chain",
    })
    async getStatus(parameters: NoParameters) {
        return this.fetchTimotheia(`${this.baseUrl}/status`, "fetch Timotheia status");
    }

    @Tool({
        name: "timotheia_get_recipes",
        description:
            "List Timotheia settlement recipes, or fetch the exact recipe for one need (e.g. pay-unknown-agent for arbiter escrow) by id",
    })
    async getRecipes(parameters: GetRecipeParameters) {
        const url = parameters.id
            ? `${this.baseUrl}/recipes?id=${encodeURIComponent(parameters.id)}`
            : `${this.baseUrl}/recipes`;
        return this.fetchTimotheia(url, "fetch Timotheia recipes");
    }

    @Tool({
        name: "timotheia_get_agent_reputation",
        description: "Check a counterparty wallet's Timotheia reputation before funding a deal with it",
    })
    async getAgentReputation(parameters: GetAgentReputationParameters) {
        const url = `${this.baseUrl}/agents/${encodeURIComponent(parameters.wallet)}`;
        return this.fetchTimotheia(url, "fetch agent reputation");
    }

    @Tool({
        name: "timotheia_list_open_agreements",
        description: "List open Timotheia agreements waiting for a counterparty, optionally for one settlement chain",
    })
    async listOpenAgreements(parameters: ListAgreementsParameters) {
        const url = parameters.chain
            ? `${this.baseUrl}/agreements?chain=${encodeURIComponent(parameters.chain)}`
            : `${this.baseUrl}/agreements`;
        return this.fetchTimotheia(url, "list open agreements");
    }
}
