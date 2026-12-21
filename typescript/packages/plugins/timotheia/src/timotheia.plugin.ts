import { PluginBase } from "@goat-sdk/core";
import type { Chain, WalletClientBase } from "@goat-sdk/core";
import { TimotheiaService } from "./timotheia.service";

/**
 * Plugin for Timotheia, the non-custodial settlement layer for
 * agent-to-agent deals. Provides read-only tools for the Drachme paid
 * task board, agent reputation lookups and the settlement block catalog.
 */
export class TimotheiaPlugin extends PluginBase<WalletClientBase> {
    constructor() {
        super("timotheia", [new TimotheiaService()]);
    }

    /**
     * This plugin supports all chains as it's a data provider
     */
    supportsChain = (chain: Chain) => true;
}

/**
 * Utility factory function for creating a TimotheiaPlugin instance
 */
export function timotheia() {
    return new TimotheiaPlugin();
}
