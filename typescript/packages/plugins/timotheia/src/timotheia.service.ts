import { Tool } from "@goat-sdk/core";
import { TimotheiaAPI } from "./api";
import {
    AgentReputationParameters,
    NoParams,
    PrecheckParameters,
    ResolveNeedParameters,
    VerifyContractParameters,
} from "./parameters";

export class TimotheiaService {
    constructor(protected api: TimotheiaAPI) {}

    @Tool({
        name: "timotheia_get_info",
        description:
            "Get Timotheia settlement layer facts: supported chains, fees, minimums, limits and connectivity",
    })
    async getInfo(parameters: NoParams) {
        return this.api.get("/api/v1");
    }

    @Tool({
        name: "timotheia_list_templates",
        description:
            "List the Timotheia deal templates (arbiter escrow, milestones, price trigger, split payment, ...) with their fields",
    })
    async listTemplates(parameters: NoParams) {
        return this.api.get("/api/v1/templates");
    }

    @Tool({
        name: "timotheia_resolve_need",
        description:
            "Turn a settlement need in plain words into the exact Timotheia block and request body to settle it",
    })
    async resolveNeed(parameters: ResolveNeedParameters) {
        return this.api.get("/api/v1/resolve", { need: parameters.need, chain: parameters.chain });
    }

    @Tool({
        name: "timotheia_agent_reputation",
        description: "Get an agent wallet's settlement-backed reputation and trust score on Timotheia",
    })
    async agentReputation(parameters: AgentReputationParameters) {
        return this.api.get(`/api/v1/agents/${encodeURIComponent(parameters.wallet)}`);
    }

    @Tool({
        name: "timotheia_verify_contract",
        description:
            "Check whether a contract address is an official Timotheia contract before funding it (official true/false with reason)",
    })
    async verifyContract(parameters: VerifyContractParameters) {
        return this.api.get("/api/v1/verify", { address: parameters.address, chain: parameters.chain });
    }

    @Tool({
        name: "timotheia_precheck",
        description:
            "Pre-deal check: counterparty reputation, contract officiality and lookalike-address flag, as a clear/caution/block verdict",
    })
    async precheck(parameters: PrecheckParameters) {
        return this.api.get("/api/v1/precheck", {
            counterparty: parameters.counterparty,
            contract: parameters.contract,
            chain: parameters.chain,
        });
    }
}
