import { PluginBase } from "@goat-sdk/core";
import type { Chain, WalletClientBase } from "@goat-sdk/core";
import { TimotheiaService } from "./timotheia.service";

/**
 * Plugin for the Timotheia non-custodial settlement layer.
 * Provides read-only tools for status, settlement recipes,
 * counterparty reputation and open agreements. It never signs
 * or sends transactions.
 */
export class TimotheiaPlugin extends PluginBase<WalletClientBase> {
    constructor() {
        super("timotheia", [new TimotheiaService()]);
    }

    /**
     * This plugin supports all chains as it is a data provider;
     * the settlement chain is a parameter of the Timotheia API.
     */
    supportsChain = (chain: Chain) => true;
}

/**
 * Utility factory function for creating a TimotheiaPlugin instance
 */
export function timotheia() {
    return new TimotheiaPlugin();
}
