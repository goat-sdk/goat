import { PluginBase } from "@goat-sdk/core";
import { TimotheiaAPI } from "./api";
import { TimotheiaService } from "./timotheia.service";

interface TimotheiaPluginOptions {
    baseUrl?: string;
}

export class TimotheiaPlugin extends PluginBase {
    constructor(options: TimotheiaPluginOptions = {}) {
        super("timotheia", [new TimotheiaService(new TimotheiaAPI(options.baseUrl))]);
    }

    supportsChain = () => true;
}

export function timotheia(options: TimotheiaPluginOptions = {}) {
    return new TimotheiaPlugin(options);
}
