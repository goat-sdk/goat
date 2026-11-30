import { type Chain, PluginBase } from "@goat-sdk/core";
import type { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { SODAX_SWAPS_API_URL } from "./constants";
import { SodaxService } from "./sodax.service";
import { getSodaxChainKey } from "./utils";

export type SodaxPluginOptions = {
    /**
     * Optional SODAX partner API key from https://portal.sodax.com, sent as the `x-api-key` header.
     * The public API accepts requests without a key today.
     */
    apiKey?: string;
    /** Base URL of the SODAX Swaps API. Defaults to https://api.sodax.com/v1/swaps. */
    baseUrl?: string;
    /** Sonic RPC URL used to read the wallet's SODAX hub wallet before trading. Defaults to https://rpc.soniclabs.com. */
    sonicRpcUrl?: string;
};

export class SodaxPlugin extends PluginBase<EVMWalletClient> {
    constructor(options: SodaxPluginOptions = {}) {
        super("sodax", [
            new SodaxService({
                baseUrl: (options.baseUrl ?? SODAX_SWAPS_API_URL).replace(/\/+$/, ""),
                apiKey: options.apiKey,
                sonicRpcUrl: options.sonicRpcUrl,
            }),
        ]);
    }

    supportsChain = (chain: Chain) => chain.type === "evm" && getSodaxChainKey(chain.id) !== undefined;
}

export function sodax(options: SodaxPluginOptions = {}) {
    return new SodaxPlugin(options);
}
