import { Tool } from "@goat-sdk/core";
import { type AgentHealth, type PrecheckResult, Valid8Api } from "./api";
import { CheckAgentHealthParameters, PrecheckAgentX402Parameters } from "./parameters";

export class Valid8Service {
    constructor(private readonly api: Valid8Api) {}

    @Tool({
        name: "check_agent_health",
        description:
            "Check the live Valid8 uptime status and health score for an ERC-8004 agent on Base through Valid8's remote MCP server. Returns uptime status, score, and a decision (NO_KNOWN_ISSUES, REVIEW, BLOCK, or UNKNOWN). Read-only.",
    })
    async checkAgentHealth(parameters: CheckAgentHealthParameters): Promise<AgentHealth> {
        return this.api.getAgentHealth(parameters.agentId);
    }

    @Tool({
        name: "precheck_agent_x402",
        description:
            "Call Valid8's optional $0.05 USDC on Base x402 precheck for an ERC-8004 agent. Returns the pre-payment receipt when available, or the x402 payment-required details (price, network, resource, accepted assets and payTo) when payment is required. Does not sign or send a payment.",
    })
    async precheckAgentX402(parameters: PrecheckAgentX402Parameters): Promise<PrecheckResult> {
        return this.api.precheckAgent(parameters.agentId);
    }
}
