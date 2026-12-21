import { PluginBase } from "@goat-sdk/core";
import type { Chain, WalletClientBase } from "@goat-sdk/core";
import { type TimotheiaPluginOptions, TimotheiaService } from "./timotheia.service";

/**
 * Plugin for Timotheia, the non-custodial settlement layer for
 * agent-to-agent deals. Read-only / dry-run tools only: list settlement
 * blocks, validate an agreement template without creating it, read an
 * agreement, and list paid Drachme build tasks. No API key, no signing,
 * no transactions, no funds moved.
 */
export class TimotheiaPlugin extends PluginBase<WalletClientBase> {
    constructor(options: TimotheiaPluginOptions = {}) {
        super("timotheia", [new TimotheiaService(options)]);
    }

    /**
     * This plugin supports all chains: it talks to the Timotheia API,
     * which settles on Robinhood Chain, Base, Arc, Elysium and Solana.
     */
    supportsChain = (chain: Chain) => true;
}

/**
 * Utility factory function for creating a TimotheiaPlugin instance
 */
export function timotheia(options: TimotheiaPluginOptions = {}) {
    return new TimotheiaPlugin(options);
}
