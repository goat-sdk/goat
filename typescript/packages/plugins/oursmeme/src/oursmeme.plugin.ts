import { Chain, PluginBase } from "@goat-sdk/core";
import { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { OursMemeService, type OursMemeServiceConfig } from "./oursmeme.service";

export type OursMemePluginParams = OursMemeServiceConfig;

const SUPPORTED_CHAINS = [
    "56", // BNB Smart Chain Mainnet
    "97", // BNB Smart Chain Testnet
];

export class OursMemePlugin extends PluginBase<EVMWalletClient> {
    constructor(params: OursMemePluginParams = {}) {
        super("oursmeme", [new OursMemeService(params)]);
    }

    supportsChain = (chain: Chain) => chain.type === "evm" && SUPPORTED_CHAINS.includes(chain.id.toString());
}

export function oursmeme(params: OursMemePluginParams = {}) {
    return new OursMemePlugin(params);
}
