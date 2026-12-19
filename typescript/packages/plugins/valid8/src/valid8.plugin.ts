import { type Chain, PluginBase } from "@goat-sdk/core";
import { Valid8Api } from "./api";
import { Valid8Service } from "./valid8.service";

export interface Valid8PluginOptions {
    baseUrl?: string;
}

export class Valid8Plugin extends PluginBase {
    constructor(options: Valid8PluginOptions = {}) {
        const api = new Valid8Api(options.baseUrl);
        super("valid8", [new Valid8Service(api)]);
    }

    supportsChain(chain: Chain): boolean {
        return true;
    }
}

export function valid8(options: Valid8PluginOptions = {}) {
    return new Valid8Plugin(options);
}
