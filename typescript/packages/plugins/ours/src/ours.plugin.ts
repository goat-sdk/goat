import { Chain, PluginBase } from "@goat-sdk/core";
import { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { OursService } from "./ours.service";

export interface OursPluginOptions {
    mcpUrl?: string;
}

const BSC_CHAIN_ID = 56;

export class OursPlugin extends PluginBase<EVMWalletClient> {
    constructor(options: OursPluginOptions = {}) {
        super("ours", [new OursService(options.mcpUrl)]);
    }

    supportsChain = (chain: Chain) => chain.type === "evm" && chain.id === BSC_CHAIN_ID;
}

export function ours(options: OursPluginOptions = {}) {
    return new OursPlugin(options);
}
