import { type Chain, PluginBase, type WalletClientBase } from "@goat-sdk/core";
import type { PredictAsiaXOptions } from "./api";
import { PredictAsiaXService } from "./predictasiax.service";

/**
 * Plugin for PredictAsiaX prediction markets (binary YES/NO markets settled in USDT).
 * Market data tools need no key; balance, positions and order tools need an API key.
 */
export class PredictAsiaXPlugin extends PluginBase<WalletClientBase> {
    constructor(options: PredictAsiaXOptions = {}) {
        super("predictasiax", [new PredictAsiaXService(options)]);
    }

    /**
     * PredictAsiaX is reached over its HTTP API, so the plugin works with any chain
     */
    supportsChain = (_chain: Chain) => true;
}

/**
 * Factory function for creating a PredictAsiaXPlugin instance
 */
export function predictasiax(options: PredictAsiaXOptions = {}) {
    return new PredictAsiaXPlugin(options);
}
