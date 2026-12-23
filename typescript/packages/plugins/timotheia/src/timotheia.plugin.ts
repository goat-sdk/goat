import { PluginBase } from "@goat-sdk/core";
import type { Chain, WalletClientBase } from "@goat-sdk/core";
import { TimotheiaService } from "./timotheia.service";

/**
 * Plugin for Timotheia escrowed settlement between agents.
 * Read-only discovery tools: settlement blocks, counterparty reputation, recipes.
 */
export class TimotheiaPlugin extends PluginBase<WalletClientBase> {
    constructor() {
        super("timotheia", [new TimotheiaService()]);
    }

    supportsChain = (chain: Chain) => true;
}

export function timotheia() {
    return new TimotheiaPlugin();
}
