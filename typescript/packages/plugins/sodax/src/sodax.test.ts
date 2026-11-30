import { encodeFunctionData, erc20Abi } from "viem";
import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQuoteParametersSchema, getTradeStatusParametersSchema, tradeParametersSchema } from "./parameters";
import { type SodaxWallet, getQuote, getSupportedTokens, getTradeStatus, trade } from "./sodax.actions";
import { applySlippage, assertApprovalTx, findToken, getSodaxChainKey } from "./utils";

const BASE_URL = "https://api.sodax.com/v1/swaps";
const OPTIONS = {
    baseUrl: BASE_URL,
    approvalPollIntervalMs: 1,
    approvalPollTimeoutMs: 20,
    submitAttempts: 2,
    submitRetryDelayMs: 1,
};
const WALLET = "0x71C234708F9E949C6D30AdAAa6a2866E348979ed";
const SOLANA_RECIPIENT = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const ARB_USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const SOL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const NATIVE = "0x0000000000000000000000000000000000000000";
const ASSET_MANAGER = "0x348BE44F63A458be9C1b13D6fD8e99048F297Bc3";
const TX_HASH = `0x${"ab".repeat(32)}`;
const APPROVE_HASH = `0x${"cd".repeat(32)}`;

const BASE_TOKENS = [
    { symbol: "ETH", name: "Ethereum", decimals: 18, address: NATIVE },
    { symbol: "USDC", name: "USD Coin", decimals: 6, address: BASE_USDC },
];
const ARB_TOKENS = [{ symbol: "USDC", name: "USD Coin", decimals: 6, address: ARB_USDC }];
const SOL_TOKENS = [
    { symbol: "SOL", name: "Solana", decimals: 9, address: "11111111111111111111111111111111" },
    { symbol: "USDC", name: "USD Coin", decimals: 6, address: SOL_USDC },
];

const INTENT = {
    intentId: "1",
    creator: "0x7633847Cd63307f53aFB3417e42B600A316896bd",
    inputToken: "0x72E852545B024ddCbc5b70C1bCBDAA025164259C",
    outputToken: "0xdB7BdA65c3a1C51D64dC4444e418684677334109",
    inputAmount: "10000000",
    minOutputAmount: "9893613",
    deadline: "1794813264",
    allowPartialFill: false,
    srcChain: "30",
    dstChain: "23",
    srcAddress: WALLET,
    dstAddress: WALLET,
    solver: NATIVE,
    data: "0x",
};

const approveData = (spender: string, amount: bigint) =>
    encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender as `0x${string}`, amount] });

type Route = { status?: number; body: unknown };

function mockSodaxApi(routes: Record<string, Route>) {
    return vi.fn(async (url: string, init?: RequestInit) => {
        const path = url.replace(BASE_URL, "").split("?")[0];
        const route = routes[`${init?.method ?? "GET"} ${path}`];
        if (!route) {
            return { ok: false, status: 404, text: async () => JSON.stringify({ message: "not found" }) };
        }
        const status = route.status ?? 200;
        return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(route.body) };
    });
}

const defaultRoutes = (): Record<string, Route> => ({
    "GET /tokens/0x2105.base": { body: BASE_TOKENS },
    "GET /tokens/0xa4b1.arbitrum": { body: ARB_TOKENS },
    "GET /tokens/solana": { body: SOL_TOKENS },
    "POST /quote": { body: { quotedAmount: "9993549" } },
    "GET /deadline": { body: { deadline: "1794813264" } },
    "POST /intents": {
        body: {
            tx: { from: WALLET, to: ASSET_MANAGER, value: "0", data: "0xc6b4180b" },
            intent: INTENT,
            relayData: { address: INTENT.creator, payload: "0x1234" },
        },
    },
    "POST /allowance/check": { body: { valid: false } },
    "POST /approve": {
        body: { tx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(ASSET_MANAGER, 10000000n) } },
    },
    "POST /submit-tx": { body: { success: true, data: { status: "inserted" } } },
});

function bodyOf(fetchMock: Mock, path: string): Record<string, unknown> {
    const call = fetchMock.mock.calls.find(([url]) => (url as string).includes(path));
    if (!call) throw new Error(`no call to ${path}`);
    return JSON.parse((call[1] as RequestInit).body as string);
}

function mockWallet(chainId = 8453) {
    const sendTransaction = vi.fn();
    const read = vi.fn(async () => ({ value: 10n ** 30n }));
    const wallet = {
        getAddress: () => WALLET,
        getChain: () => ({
            type: "evm" as const,
            id: chainId,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        }),
        sendTransaction,
        read,
    } as unknown as SodaxWallet;
    return { wallet, sendTransaction, read };
}

describe("SODAX plugin", () => {
    const originalFetch = global.fetch;
    let fetchMock: Mock;
    let mock: ReturnType<typeof mockWallet>;

    const useRoutes = (routes: Record<string, Route>) => {
        fetchMock = mockSodaxApi(routes);
        global.fetch = fetchMock as unknown as typeof fetch;
    };

    beforeEach(() => {
        useRoutes(defaultRoutes());
        mock = mockWallet();
        mock.sendTransaction.mockImplementation(async (tx: { data: string }) => ({
            hash: tx.data.startsWith("0x095ea7b3") ? APPROVE_HASH : TX_HASH,
            status: "success",
        }));
    });

    afterEach(() => {
        global.fetch = originalFetch;
    });

    describe("parameters", () => {
        it("accepts valid input and leaves optional fields unset", () => {
            const parsed = tradeParametersSchema.parse({ inputToken: "USDC", outputToken: "USDC", amount: "10" });
            expect(parsed.slippageBps).toBeUndefined();
            expect(parsed.destinationChainKey).toBeUndefined();
        });

        it("rejects invalid amounts, slippage and hashes", () => {
            for (const amount of ["0", "0.0", "-1", "1e6", "abc", ""]) {
                expect(getQuoteParametersSchema.safeParse({ inputToken: "A", outputToken: "B", amount }).success).toBe(
                    false,
                );
            }
            for (const slippageBps of [-1, 5001, 1.5]) {
                expect(
                    tradeParametersSchema.safeParse({ inputToken: "A", outputToken: "B", amount: "1", slippageBps })
                        .success,
                ).toBe(false);
            }
            expect(getTradeStatusParametersSchema.safeParse({ txHash: "0x1234" }).success).toBe(false);
            expect(getTradeStatusParametersSchema.safeParse({ txHash: TX_HASH }).success).toBe(true);
        });
    });

    describe("utils", () => {
        it("applies slippage in basis points", () => {
            expect(applySlippage(10_000n, 100)).toBe(9_900n);
            expect(applySlippage(10_000n, 0)).toBe(10_000n);
            expect(() => applySlippage(10_000n, 5001)).toThrow();
        });

        it("finds tokens by address or symbol", () => {
            expect(findToken(BASE_TOKENS, BASE_USDC.toLowerCase(), "0x2105.base").symbol).toBe("USDC");
            expect(findToken(BASE_TOKENS, "usdc", "0x2105.base").address).toBe(BASE_USDC);
            expect(findToken(SOL_TOKENS, SOL_USDC, "solana").symbol).toBe("USDC");
            expect(() => findToken(BASE_TOKENS, "DOGE", "0x2105.base")).toThrow(/not supported/);
            const dupes = [...BASE_TOKENS, { symbol: "USDC", decimals: 6, address: ARB_USDC }];
            expect(() => findToken(dupes, "USDC", "0x2105.base")).toThrow(/several tokens/);
        });

        it("maps supported EVM chain IDs to SODAX chain keys", () => {
            expect(getSodaxChainKey(8453)).toBe("0x2105.base");
            expect(getSodaxChainKey(42161)).toBe("0xa4b1.arbitrum");
            expect(getSodaxChainKey(295)).toBeUndefined();
            expect(getSodaxChainKey(11155111)).toBeUndefined();
        });

        it("rejects approvals that are not ERC20 approve calls", () => {
            const tx = { from: WALLET, to: BASE_USDC, value: "0", data: "0xdeadbeef" };
            expect(() => assertApprovalTx(tx, BASE_USDC, ASSET_MANAGER, 1n)).toThrow(/not an ERC20/);
        });
    });

    describe("sodax_get_supported_tokens", () => {
        it("lists tokens on the wallet network by default", async () => {
            const result = await getSupportedTokens(OPTIONS, mock.wallet, {});
            expect(result).toMatchObject({ chainKey: "0x2105.base" });
            expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/tokens/0x2105.base`);
        });

        it("lists every network with 'all'", async () => {
            useRoutes({ "GET /tokens": { body: { "0x2105.base": BASE_TOKENS, solana: SOL_TOKENS } } });
            const result = await getSupportedTokens(OPTIONS, mock.wallet, { chainKey: "all" });
            expect(result.chains).toEqual(["0x2105.base", "solana"]);
        });

        it("sends the API key header when configured", async () => {
            await getSupportedTokens({ ...OPTIONS, apiKey: "test-key" }, mock.wallet, {});
            const init = fetchMock.mock.calls[0][1] as RequestInit;
            expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key");
        });

        it("throws on unsupported source networks", async () => {
            await expect(getSupportedTokens(OPTIONS, mockWallet(11155111).wallet, {})).rejects.toThrow(
                /chain ID 11155111/,
            );
        });

        it("throws for an unknown chain key instead of returning an empty list", async () => {
            useRoutes({ "GET /tokens/nowhere": { body: [] } });
            await expect(getSupportedTokens(OPTIONS, mock.wallet, { chainKey: "nowhere" })).rejects.toThrow(
                /no tokens on nowhere/,
            );
        });

        it("surfaces API errors", async () => {
            useRoutes({ "GET /tokens/0x2105.base": { status: 500, body: { message: "boom" } } });
            await expect(getSupportedTokens(OPTIONS, mock.wallet, {})).rejects.toThrow(
                "SODAX API /tokens/0x2105.base returned 500: boom",
            );
        });
    });

    describe("sodax_get_quote", () => {
        it("quotes a cross-network trade in base units and formats the output", async () => {
            const result = await getQuote(OPTIONS, mock.wallet, {
                inputToken: "USDC",
                outputToken: "USDC",
                destinationChainKey: "0xa4b1.arbitrum",
                amount: "10",
            });
            expect(bodyOf(fetchMock, "/quote")).toEqual({
                tokenSrc: BASE_USDC,
                tokenSrcChainKey: "0x2105.base",
                tokenDst: ARB_USDC,
                tokenDstChainKey: "0xa4b1.arbitrum",
                amount: "10000000",
                quoteType: "exact_input",
            });
            expect(result.expectedOutput).toBe("9.993549");
            expect(result.expectedOutputBaseUnits).toBe("9993549");
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("throws for an unsupported token", async () => {
            await expect(
                getQuote(OPTIONS, mock.wallet, { inputToken: "DOGE", outputToken: "USDC", amount: "1" }),
            ).rejects.toThrow(/DOGE is not supported/);
        });

        it("throws for an unknown destination network", async () => {
            // The live API answers 200 with an empty list for unknown chain keys.
            useRoutes({ ...defaultRoutes(), "GET /tokens/nowhere": { body: [] } });
            await expect(
                getQuote(OPTIONS, mock.wallet, {
                    inputToken: "USDC",
                    outputToken: "USDC",
                    destinationChainKey: "nowhere",
                    amount: "1",
                }),
            ).rejects.toThrow(/SODAX has no tokens on nowhere/);
        });

        it("rejects amounts with more decimals than the token", async () => {
            await expect(
                getQuote(OPTIONS, mock.wallet, { inputToken: "USDC", outputToken: "ETH", amount: "1.1234567" }),
            ).rejects.toThrow(/6 decimals/);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/quote"))).toBe(false);
        });

        it("throws when the API returns no quote", async () => {
            useRoutes({ ...defaultRoutes(), "POST /quote": { body: {} } });
            await expect(
                getQuote(OPTIONS, mock.wallet, { inputToken: "USDC", outputToken: "ETH", amount: "1" }),
            ).rejects.toThrow(/no quoted amount/);
        });
    });

    describe("sodax_trade", () => {
        const args = {
            inputToken: "USDC",
            outputToken: "USDC",
            destinationChainKey: "0xa4b1.arbitrum",
            amount: "10",
        };

        it("approves, creates the intent and submits it to SODAX", async () => {
            mock.read.mockResolvedValue({ value: 10000000n });
            const result = await trade(OPTIONS, mock.wallet, args);

            const intent = bodyOf(fetchMock, "/intents");
            expect(intent).toMatchObject({
                srcChainKey: "0x2105.base",
                dstChainKey: "0xa4b1.arbitrum",
                inputToken: BASE_USDC,
                outputToken: ARB_USDC,
                inputAmount: "10000000",
                minOutputAmount: "9893613",
                deadline: "1794813264",
                srcAddress: WALLET,
                dstAddress: WALLET,
                solver: NATIVE,
            });
            expect(mock.sendTransaction).toHaveBeenNthCalledWith(1, {
                to: BASE_USDC,
                data: approveData(ASSET_MANAGER, 10000000n),
                value: 0n,
            });
            expect(mock.sendTransaction).toHaveBeenNthCalledWith(2, {
                to: ASSET_MANAGER,
                data: "0xc6b4180b",
                value: 0n,
            });
            expect(mock.read).toHaveBeenCalledWith(
                expect.objectContaining({
                    address: BASE_USDC,
                    functionName: "allowance",
                    args: [WALLET, ASSET_MANAGER],
                }),
            );
            expect(bodyOf(fetchMock, "/submit-tx")).toEqual({
                txHash: TX_HASH,
                srcChainKey: "0x2105.base",
                walletAddress: WALLET,
                intent: INTENT,
                relayData: "0x1234",
            });
            expect(result).toMatchObject({
                status: "submitted",
                txHash: TX_HASH,
                approvalTxHashes: [APPROVE_HASH],
                minimumOutput: "9.893613 USDC",
                recipient: WALLET,
            });
        });

        it("applies a custom slippage", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /allowance/check": { body: { valid: true } },
                "POST /intents": {
                    body: {
                        tx: { from: WALLET, to: ASSET_MANAGER, value: "0", data: "0xc6b4180b" },
                        intent: { ...INTENT, minOutputAmount: "9943581" },
                        relayData: { address: INTENT.creator, payload: "0x1234" },
                    },
                },
            });
            await trade(OPTIONS, mock.wallet, { ...args, slippageBps: 50 });
            expect(bodyOf(fetchMock, "/intents").minOutputAmount).toBe("9943581");
        });

        it("skips the approval when the allowance is sufficient", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            await trade(OPTIONS, mock.wallet, args);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(1);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/approve"))).toBe(false);
        });

        it("sends native value and skips allowance checks for the native asset", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": {
                    body: {
                        tx: { from: WALLET, to: ASSET_MANAGER, value: "1000000000000000", data: "0xc6b4180b" },
                        intent: { ...INTENT, inputAmount: "1000000000000000" },
                        relayData: { address: INTENT.creator, payload: "0x1234" },
                    },
                },
            });
            await trade(OPTIONS, mock.wallet, { ...args, inputToken: "ETH", amount: "0.001" });
            expect(mock.sendTransaction).toHaveBeenCalledTimes(1);
            expect(mock.sendTransaction).toHaveBeenCalledWith({
                to: ASSET_MANAGER,
                data: "0xc6b4180b",
                value: 1000000000000000n,
            });
            expect(fetchMock.mock.calls.some(([url]) => (url as string).includes("/allowance"))).toBe(false);
        });

        it("requires a destination address for non-EVM destinations", async () => {
            await expect(trade(OPTIONS, mock.wallet, { ...args, destinationChainKey: "solana" })).rejects.toThrow(
                /destinationAddress is required/,
            );
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("passes the destination address for Solana", async () => {
            await trade(OPTIONS, mock.wallet, {
                ...args,
                destinationChainKey: "solana",
                destinationAddress: SOLANA_RECIPIENT,
            });
            expect(bodyOf(fetchMock, "/intents")).toMatchObject({
                outputToken: SOL_USDC,
                dstAddress: SOLANA_RECIPIENT,
            });
        });

        it("refuses an approval for a different spender", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /approve": {
                    body: { tx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(WALLET, 10000000n) } },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/does not match the trade contract/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses an approval for more than the trade amount", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /approve": {
                    body: {
                        tx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(ASSET_MANAGER, 2n ** 255n) },
                    },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/approval amount/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses an approval that sends native value", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /approve": {
                    body: {
                        tx: { from: WALLET, to: BASE_USDC, value: "1", data: approveData(ASSET_MANAGER, 10000000n) },
                    },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/must not send native value/);
        });

        it("refuses a trade transaction from another address", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": {
                    body: {
                        tx: { from: ASSET_MANAGER, to: ASSET_MANAGER, value: "0", data: "0xc6b4180b" },
                        intent: INTENT,
                        relayData: { address: INTENT.creator, payload: "0x1234" },
                    },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/not from the wallet address/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses a token trade transaction that sends native value", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": {
                    body: {
                        tx: { from: WALLET, to: ASSET_MANAGER, value: "5", data: "0xc6b4180b" },
                        intent: INTENT,
                        relayData: { address: INTENT.creator, payload: "0x1234" },
                    },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/does not match the expected 0/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("resets the allowance first when SODAX asks for it", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /approve": {
                    body: {
                        resetTx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(ASSET_MANAGER, 0n) },
                        tx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(ASSET_MANAGER, 10000000n) },
                    },
                },
            });
            await trade(OPTIONS, mock.wallet, args);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(3);
            expect(mock.sendTransaction.mock.calls[0][0].data).toBe(approveData(ASSET_MANAGER, 0n));
            expect(mock.sendTransaction.mock.calls[1][0].data).toBe(approveData(ASSET_MANAGER, 10000000n));
        });

        it("stops when the approval reverts", async () => {
            mock.sendTransaction.mockResolvedValueOnce({ hash: APPROVE_HASH, status: "reverted" });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/approval transaction .* reverted/);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(1);
        });

        it("waits for the approval to show up onchain when the wallet does not report a status", async () => {
            mock.sendTransaction.mockImplementation(async (tx: { data: string }) => ({
                hash: tx.data.startsWith("0x095ea7b3") ? APPROVE_HASH : TX_HASH,
            }));
            mock.read.mockResolvedValueOnce({ value: 0n }).mockResolvedValue({ value: 10000000n });
            await trade(OPTIONS, mock.wallet, args);
            expect(mock.read).toHaveBeenCalledTimes(2);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(2);
        });

        it("does not send the trade when the approval never shows up onchain", async () => {
            mock.read.mockResolvedValue({ value: 0n });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/not visible onchain/);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(1);
        });

        it("requires a destination address for Hedera", async () => {
            await expect(trade(OPTIONS, mock.wallet, { ...args, destinationChainKey: "hedera" })).rejects.toThrow(
                /destinationAddress is required when trading to hedera/,
            );
        });

        it("retries the hand-off to SODAX", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            const realFetch = fetchMock.getMockImplementation();
            let calls = 0;
            fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
                if (url.endsWith("/submit-tx") && calls++ === 0) {
                    return { ok: false, status: 429, text: async () => JSON.stringify({ message: "slow down" }) };
                }
                return realFetch?.(url, init);
            });
            const result = await trade(OPTIONS, mock.wallet, args);
            expect(calls).toBe(2);
            expect(result.status).toBe("submitted");
        });

        it("returns the hash and warns against trading again when the hand-off keeps failing", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /allowance/check": { body: { valid: true } },
                "POST /submit-tx": { status: 500, body: { message: "down" } },
            });
            const result = await trade(OPTIONS, mock.wallet, args);
            expect(result).toMatchObject({
                status: "sent_not_relayed",
                txHash: TX_HASH,
                sourceChainKey: "0x2105.base",
            });
            expect(result.message).toContain("Do NOT call sodax_trade again");
            expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith("/submit-tx"))).toHaveLength(2);
        });

        it("refuses a wallet result without an onchain hash", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            mock.sendTransaction.mockResolvedValueOnce({ hash: "" });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/no onchain transaction hash/);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/submit-tx"))).toBe(false);
        });

        for (const [field, value] of [
            ["dstAddress", ASSET_MANAGER],
            ["srcAddress", ASSET_MANAGER],
            ["minOutputAmount", "1"],
            ["solver", ASSET_MANAGER],
            ["allowPartialFill", true],
            ["deadline", "1"],
            ["inputAmount", "1"],
        ] as const) {
            it(`refuses an intent with a different ${field}`, async () => {
                useRoutes({
                    ...defaultRoutes(),
                    "POST /intents": {
                        body: {
                            tx: { from: WALLET, to: ASSET_MANAGER, value: "0", data: "0xc6b4180b" },
                            intent: { ...INTENT, [field]: value },
                            relayData: { address: INTENT.creator, payload: "0x1234" },
                        },
                    },
                });
                await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(
                    new RegExp(`does not match the request: ${field}`),
                );
                expect(mock.sendTransaction).not.toHaveBeenCalled();
            });
        }

        it("does not submit a reverted trade transaction", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            mock.sendTransaction.mockResolvedValueOnce({ hash: TX_HASH, status: "reverted" });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/trade transaction .* reverted/);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/submit-tx"))).toBe(false);
        });
    });

    describe("sodax_get_trade_status", () => {
        it("reports a solved trade", async () => {
            useRoutes({
                "GET /submit-tx/status": {
                    body: {
                        success: true,
                        data: { status: "solved", result: { dstIntentTxHash: "0xhub", fillTxHash: "0xfill" } },
                    },
                },
            });
            const result = await getTradeStatus(OPTIONS, mock.wallet, { txHash: TX_HASH });
            expect(fetchMock.mock.calls[0][0]).toBe(
                `${BASE_URL}/submit-tx/status?txHash=${TX_HASH}&srcChainKey=0x2105.base`,
            );
            expect(result).toMatchObject({ status: "solved", hubIntentTxHash: "0xhub", fillTxHash: "0xfill" });
        });

        it("reports a failed trade with its message", async () => {
            useRoutes({
                "GET /submit-tx/status": {
                    body: { success: true, data: { status: "failed", userMessage: "Intent expired" } },
                },
            });
            const result = await getTradeStatus(OPTIONS, mock.wallet, {
                txHash: TX_HASH,
                sourceChainKey: "0xa4b1.arbitrum",
            });
            expect(result.status).toBe("failed");
            expect(result.message).toContain("Intent expired");
            expect(result.message).toContain("cancelled");
        });

        it("reports trades in progress", async () => {
            useRoutes({ "GET /submit-tx/status": { body: { success: true, data: { status: "relaying" } } } });
            const result = await getTradeStatus(OPTIONS, mock.wallet, { txHash: TX_HASH });
            expect(result.message).toContain("still in progress");
        });

        it("surfaces not found errors", async () => {
            useRoutes({
                "GET /submit-tx/status": { status: 404, body: { message: "Swap transaction not found" } },
            });
            await expect(getTradeStatus(OPTIONS, mock.wallet, { txHash: TX_HASH })).rejects.toThrow(
                /404: Swap transaction not found/,
            );
        });
    });
});
