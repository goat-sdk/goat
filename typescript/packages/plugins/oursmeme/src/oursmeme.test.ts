import type { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OursMemeService, computeOiBalancingHint, oursmeme } from "../dist/index.mjs";

describe("OursMemePlugin", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("supports BNB Smart Chain Mainnet (56) and Testnet (97) and registers all 6 tools", () => {
        const plugin = oursmeme();
        expect(plugin.supportsChain({ type: "evm", id: 56 })).toBe(true);
        expect(plugin.supportsChain({ type: "evm", id: 97 })).toBe(true);
        expect(plugin.supportsChain({ type: "evm", id: 1 })).toBe(false);
        expect(plugin.supportsChain({ type: "solana" })).toBe(false);

        const mockWallet = {
            getAddress: () => "0x1111111111111111111111111111111111111111",
            getChain: () => ({ type: "evm", id: 97 }),
        } as unknown as EVMWalletClient;

        const tools = plugin.getTools(mockWallet);
        expect(tools.map((t) => t.name)).toEqual([
            "oursmeme_list_markets",
            "oursmeme_get_market",
            "oursmeme_get_account",
            "oursmeme_open_position",
            "oursmeme_close_position",
            "oursmeme_deposit_lp",
        ]);
    });

    it("computes 0.02% (2 bps) OI-balancing fee side accurately", () => {
        expect(computeOiBalancingHint(32)).toEqual({
            minorityOpenSide: "long",
            minorityOpenFeeBps: 2,
            majorityOpenFeeBps: 3.5,
        });
        expect(computeOiBalancingHint(68)).toEqual({
            minorityOpenSide: "short",
            minorityOpenFeeBps: 2,
            majorityOpenFeeBps: 3.5,
        });
        expect(computeOiBalancingHint(50)).toEqual({
            minorityOpenSide: null,
            minorityOpenFeeBps: 3.5,
            majorityOpenFeeBps: 3.5,
        });
    });

    it("executes unsigned EVM transaction steps sequentially when dryRun is false", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
            ok: true,
            json: async () => ({
                code: 0,
                data: {
                    summary: "Market long BTC",
                    steps: [
                        {
                            step: 1,
                            description: "Approve USDC",
                            chainId: 97,
                            from: "0x1111111111111111111111111111111111111111",
                            to: "0x1779d6e43F77d3079f79Ab02B1a54177235391D3",
                            data: "0x095ea7b3",
                            value: "0",
                        },
                        {
                            step: 2,
                            description: "Open long BTC",
                            chainId: 97,
                            from: "0x1111111111111111111111111111111111111111",
                            to: "0xb217366D33cA8d58becc4BFb1dbfaCeAaBd16c4b",
                            data: "0xac9650d8",
                            value: "2190000000000000",
                        },
                    ],
                },
            }),
        } as Response);

        const sendTransaction = vi
            .fn()
            .mockResolvedValueOnce({ hash: "0xaaa" })
            .mockResolvedValueOnce({ hash: "0xbbb" });

        const mockWallet = {
            getAddress: () => "0x1111111111111111111111111111111111111111",
            getChain: () => ({ type: "evm", id: 97 }),
            sendTransaction,
        } as unknown as EVMWalletClient;

        const service = new OursMemeService({ apiBaseUrl: "https://devapi.ours.meme" });
        const result = await service.openPosition(mockWallet, {
            market: "0xd1b0c9a30d23c7abfb1e88dfa5a9cf31e12a6ba2",
            side: "long",
            collateralUsdc: 50,
            leverage: 5,
            slippagePct: 0.3,
            dryRun: false,
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(sendTransaction).toHaveBeenCalledTimes(2);
        expect(sendTransaction).toHaveBeenNthCalledWith(1, {
            to: "0x1779d6e43F77d3079f79Ab02B1a54177235391D3",
            data: "0x095ea7b3",
            value: 0n,
        });
        expect(sendTransaction).toHaveBeenNthCalledWith(2, {
            to: "0xb217366D33cA8d58becc4BFb1dbfaCeAaBd16c4b",
            data: "0xac9650d8",
            value: 2190000000000000n,
        });
        expect(result).toEqual({
            mode: "executed",
            summary: "Market long BTC",
            transactions: [
                { step: 1, description: "Approve USDC", hash: "0xaaa" },
                { step: 2, description: "Open long BTC", hash: "0xbbb" },
            ],
        });
    });
});
