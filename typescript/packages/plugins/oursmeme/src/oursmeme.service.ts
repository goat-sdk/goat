import { Tool } from "@goat-sdk/core";
import { EVMWalletClient } from "@goat-sdk/wallet-evm";
import {
    ClosePositionParameters,
    DepositLpParameters,
    GetAccountParameters,
    GetMarketParameters,
    ListMarketsParameters,
    OpenPositionParameters,
} from "./parameters";

export type OursMemeServiceConfig = {
    apiBaseUrl?: string;
    delegatedAgentAddress?: string;
};

export type UnsignedEvmStep = {
    step: number;
    description: string;
    chainId: number;
    from: string;
    to: `0x${string}`;
    data: `0x${string}`;
    value: string;
    maxGasPriceWei?: string;
};

export type TxBuildResult = {
    summary?: string;
    signer?: string;
    steps: UnsignedEvmStep[];
    [key: string]: unknown;
};

export function computeOiBalancingHint(longPct: number) {
    if (longPct < 50) {
        return {
            minorityOpenSide: "long" as const,
            minorityOpenFeeBps: 2,
            majorityOpenFeeBps: 3.5,
        };
    }
    if (longPct > 50) {
        return {
            minorityOpenSide: "short" as const,
            minorityOpenFeeBps: 2,
            majorityOpenFeeBps: 3.5,
        };
    }
    return {
        minorityOpenSide: null,
        minorityOpenFeeBps: 3.5,
        majorityOpenFeeBps: 3.5,
    };
}

export class OursMemeService {
    private readonly apiBaseUrl: string;
    private readonly delegatedAgentAddress?: string;

    constructor(config: OursMemeServiceConfig = {}) {
        this.apiBaseUrl = (config.apiBaseUrl ?? "https://devapi.ours.meme").replace(/\/+$/, "");
        this.delegatedAgentAddress = config.delegatedAgentAddress;
    }

    private async callTool<T>(toolName: string, payload: Record<string, unknown>): Promise<T> {
        const cleanPayload = Object.fromEntries(Object.entries(payload).filter(([_, v]) => v !== undefined));
        const url = `${this.apiBaseUrl}/api/agent/tools/${toolName}`;

        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(cleanPayload),
        });

        if (!response.ok) {
            throw new Error(`OursMeme API error (${response.status}) on ${toolName}: ${await response.text()}`);
        }

        const body = (await response.json()) as {
            code: number;
            msg?: string;
            data: T;
        };

        if (body.code !== 0) {
            throw new Error(`OursMeme tool ${toolName} failed (${body.code}): ${body.msg ?? "Unknown error"}`);
        }

        return body.data;
    }

    private async executeSteps(walletClient: EVMWalletClient, buildResult: TxBuildResult, dryRun: boolean) {
        if (dryRun) {
            return {
                mode: "dry_run",
                ...buildResult,
            };
        }

        const walletChainId = walletClient.getChain().id;
        const txHashes: Array<{ step: number; description: string; hash: string }> = [];

        for (const step of buildResult.steps) {
            if (step.chainId && Number(step.chainId) !== Number(walletChainId)) {
                throw new Error(
                    `Chain ID mismatch: unsigned step targets chainId ${step.chainId}, but wallet is on chainId ${walletChainId}`,
                );
            }

            const tx = await walletClient.sendTransaction({
                to: step.to,
                data: step.data,
                value: BigInt(step.value || "0"),
            });

            txHashes.push({
                step: step.step,
                description: step.description,
                hash: tx.hash,
            });
        }

        return {
            mode: "executed",
            summary: buildResult.summary,
            transactions: txHashes,
        };
    }

    @Tool({
        name: "oursmeme_list_markets",
        description:
            "List Pyth-powered perpetual markets on OursMeme (BNB Chain) with OI skew (0.02% minority-side open / majority-side close fee vs 0.035% standard fee) and funding rates",
    })
    async listMarkets(_walletClient: EVMWalletClient, parameters: ListMarketsParameters) {
        const result = await this.callTool<{
            total: number;
            markets: Array<Record<string, unknown> & { longPct?: number }>;
        }>("list_markets", {
            under: parameters.under,
            coinMargined: parameters.coinMargined,
            sort: "vol24h",
            order: "desc",
            limit: parameters.limit,
            officialOnly: parameters.officialOnly,
        });

        return {
            total: result.total,
            markets: result.markets.map((market) => ({
                ...market,
                feeHint: typeof market.longPct === "number" ? computeOiBalancingHint(market.longPct) : undefined,
            })),
        };
    }

    @Tool({
        name: "oursmeme_get_market",
        description: "Get full market parameters, contract addresses, and live Pyth on-chain bid/ask quote on OursMeme",
    })
    async getMarket(_walletClient: EVMWalletClient, parameters: GetMarketParameters) {
        return await this.callTool<Record<string, unknown>>("get_market", {
            market: parameters.market,
        });
    }

    @Tool({
        name: "oursmeme_get_account",
        description:
            "Inspect open perpetual positions, zero-lockup LP shares, and Coin-Days USDC dividends for an account on OursMeme",
    })
    async getAccount(walletClient: EVMWalletClient, parameters: GetAccountParameters) {
        return await this.callTool<Record<string, unknown>>("get_account", {
            account: parameters.account ?? walletClient.getAddress(),
        });
    }

    @Tool({
        name: "oursmeme_open_position",
        description:
            "Open a long or short perpetual position on OursMeme (BNB Chain), or preview unsigned EVM transaction steps when dryRun is true",
    })
    async openPosition(walletClient: EVMWalletClient, parameters: OpenPositionParameters) {
        const walletAddress = walletClient.getAddress();
        const account = parameters.account ?? walletAddress;
        const agent = this.delegatedAgentAddress ?? (account !== walletAddress ? walletAddress : undefined);

        const buildResult = await this.callTool<TxBuildResult>("build_open_position", {
            account,
            market: parameters.market,
            side: parameters.side,
            collateralUsdc: parameters.collateralUsdc,
            leverage: parameters.leverage,
            slippagePct: parameters.slippagePct,
            limitPrice: parameters.limitPrice,
            takeProfit: parameters.takeProfit,
            stopLoss: parameters.stopLoss,
            referralCode: parameters.referralCode,
            agent,
        });

        return await this.executeSteps(walletClient, buildResult, parameters.dryRun);
    }

    @Tool({
        name: "oursmeme_close_position",
        description:
            "Close an existing long or short perpetual position (full or partial sizeUsd) on OursMeme (BNB Chain)",
    })
    async closePosition(walletClient: EVMWalletClient, parameters: ClosePositionParameters) {
        const walletAddress = walletClient.getAddress();
        const account = parameters.account ?? walletAddress;
        const agent = this.delegatedAgentAddress ?? (account !== walletAddress ? walletAddress : undefined);

        const buildResult = await this.callTool<TxBuildResult>("build_close_position", {
            account,
            market: parameters.market,
            side: parameters.side,
            sizeUsd: parameters.sizeUsd,
            slippagePct: parameters.slippagePct,
            agent,
        });

        return await this.executeSteps(walletClient, buildResult, parameters.dryRun);
    }

    @Tool({
        name: "oursmeme_deposit_lp",
        description: "Deposit USDC or meme tokens into a zero-lockup GM/MLV perpetual liquidity pool on OursMeme",
    })
    async depositLp(walletClient: EVMWalletClient, parameters: DepositLpParameters) {
        if (parameters.usdc === undefined && parameters.tokens === undefined) {
            throw new Error("Provide either 'usdc' (for USDC-margined pools) or 'tokens' (for token-margined pools)");
        }

        const buildResult = await this.callTool<TxBuildResult>("build_deposit_lp", {
            account: walletClient.getAddress(),
            market: parameters.market,
            usdc: parameters.usdc,
            tokens: parameters.tokens,
        });

        return await this.executeSteps(walletClient, buildResult, parameters.dryRun);
    }
}
