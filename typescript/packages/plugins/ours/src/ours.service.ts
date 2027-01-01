import { Tool } from "@goat-sdk/core";
import {
    BuildOpenPositionParameters,
    GetLossMiningParameters,
    GetMarketParameters,
} from "./parameters";

const DEFAULT_MCP_URL = "https://devapi.ours.meme/api/mcp";

export class OursService {
    private readonly mcpUrl: string;

    constructor(mcpUrl: string = DEFAULT_MCP_URL) {
        this.mcpUrl = mcpUrl;
    }

    private async callMcpTool(name: string, args: Record<string, unknown>): Promise<unknown> {
        const response = await fetch(this.mcpUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
            },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: Date.now(),
                method: "tools/call",
                params: { name, arguments: args },
            }),
        });

        if (!response.ok) {
            throw new Error(`Ours MCP request failed (${response.status}): ${response.statusText}`);
        }

        return response.json();
    }

    @Tool({
        name: "ours_get_market",
        description:
            "Get live Pyth-backed perpetual market info on Ours.meme (BNB Chain, up to 50x leverage) for BTC, ETH, BNB, SOL, or DOGE.",
    })
    async getMarket(parameters: GetMarketParameters) {
        return this.callMcpTool("get_market_info", { symbol: parameters.symbol });
    }

    @Tool({
        name: "ours_build_open_position",
        description:
            "Build an unsigned non-custodial transaction payload to open a 1x-50x perpetual position on Ours.meme (BNB Chain).",
    })
    async buildOpenPosition(parameters: BuildOpenPositionParameters) {
        return this.callMcpTool("build_open_position", {
            symbol: parameters.symbol,
            side: parameters.side,
            marginUsd: parameters.marginUsd,
            leverage: parameters.leverage,
            traderAddress: parameters.traderAddress,
        });
    }

    @Tool({
        name: "ours_get_loss_mining",
        description:
            "Query T+1 LossMining epoch status and optional trader eligibility on Ours.meme.",
    })
    async getLossMining(parameters: GetLossMiningParameters) {
        return this.callMcpTool("get_loss_mining_status", {
            ...(parameters.traderAddress ? { traderAddress: parameters.traderAddress } : {}),
        });
    }
}
