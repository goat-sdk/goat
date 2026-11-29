import { type Chain, PluginBase } from "@goat-sdk/core";
import type { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { type AgentshieldOptions, AgentshieldService } from "./agentshield.service";

/**
 * Pre-payment checks from agentshield.live, paid per call with USDC on Base via x402.
 */
export class AgentshieldPlugin extends PluginBase<EVMWalletClient> {
    constructor(options: AgentshieldOptions = {}) {
        super("agentshield", [new AgentshieldService(options)]);
    }

    supportsChain = (chain: Chain) => chain.type === "evm" && chain.id === 8453;
}

export function agentshield(options: AgentshieldOptions = {}) {
    return new AgentshieldPlugin(options);
}
