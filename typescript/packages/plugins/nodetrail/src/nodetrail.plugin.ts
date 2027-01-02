import { PluginBase } from "@goat-sdk/core";
import type { Chain, WalletClientBase } from "@goat-sdk/core";
import type { NodetrailClientOptions } from "./client";
import { NodetrailService } from "./nodetrail.service";

/**
 * Plugin for the Nodetrail paid x402 API.
 * Provides tools for paid token, wallet and pre-trade checks for agents.
 * Information only. Not investment advice.
 */
export class NodetrailPlugin extends PluginBase<WalletClientBase> {
    constructor(options: NodetrailClientOptions = {}) {
        super("nodetrail", [new NodetrailService(options)]);
    }

    /**
     * This plugin supports all chains: the checks read public chain data
     * through the Nodetrail API, and payment is USDC on Base or Solana.
     */
    supportsChain = (chain: Chain) => true;
}

/**
 * Utility factory function for creating a NodetrailPlugin instance.
 * Pass a signer (or a fetch pre-wrapped by @x402/fetch 2.x) so the plugin
 * can pay the 402 quotes from your own wallet:
 *
 * ```ts
 * const tools = await getOnChainTools({
 *   wallet: // ...
 *   plugins: [nodetrail({ fetchImpl: paidFetch })],
 * });
 * ```
 */
export function nodetrail(options: NodetrailClientOptions = {}) {
    return new NodetrailPlugin(options);
}
