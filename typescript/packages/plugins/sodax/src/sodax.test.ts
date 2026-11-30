import { encodeAbiParameters, encodeFunctionData, erc20Abi, pad, parseAbi, parseAbiParameters } from "viem";
import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQuoteParametersSchema, getTradeStatusParametersSchema, tradeParametersSchema } from "./parameters";
import { type SodaxWallet, getQuote, getSupportedTokens, getTradeStatus, trade } from "./sodax.actions";
import { applySlippage, assertApprovalTx, findToken, getSodaxChainKey, parseRetryAfter } from "./utils";
import { assertTradeTx, encodeSodaxRecipient } from "./verify";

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

// Calldata fixtures encoded independently of the plugin, with the ABIs of the SODAX SDK.
const HUB_INTENTS = "0x6382D6ccD780758C5e8A6123c33ee8F4472F96ef";
const SOLANA_RECIPIENT_BYTES = "0x7e8c088760bfde1dddcf32c17f209b8242ee52aaf131facd88d0ea2c6d0b06f2";
const ATTACKER = "0x000000000000000000000000000000000000dEaD";
const SONIC_ROUTER_WALLET = "0x421Cc9466f8FcbED49eC5865ae99dBee2EcA2CB2";
const SOLANA_USDC_HUB = "0xC3f020057510ffE10Ceb882e1B48238b43d78a5e";
const fixtureAbi = parseAbi([
    "function transfer(address token, bytes to, uint256 amount, bytes data) payable",
    "struct Intent { uint256 intentId; address creator; address inputToken; address outputToken; uint256 inputAmount; uint256 minOutputAmount; uint256 deadline; bool allowPartialFill; uint256 srcChain; uint256 dstChain; bytes srcAddress; bytes dstAddress; address solver; bytes data; }",
    "function createIntent(Intent intent)",
]);

type TradeFixture = {
    token?: string;
    creator?: string;
    hubWallet?: string;
    intentOutputToken?: string;
    deadline?: bigint;
    allowPartialFill?: boolean;
    solver?: string;
    intentData?: string;
    srcChain?: bigint;
    inputToken?: string;
    hubCallValue?: bigint;
    hubApproveAmount?: bigint;
    extraHubCall?: boolean;
    amount?: bigint;
    intentAmount?: bigint;
    minOutputAmount?: bigint;
    dstChain?: bigint;
    dstAddress?: string;
    srcAddress?: string;
    hubSpender?: string;
    hubTarget?: string;
};

function createIntentData(o: TradeFixture = {}) {
    return encodeFunctionData({
        abi: fixtureAbi,
        functionName: "createIntent",
        args: [
            {
                intentId: 1n,
                creator: (o.creator ?? INTENT.creator) as `0x${string}`,
                inputToken: (o.inputToken ?? INTENT.inputToken) as `0x${string}`,
                outputToken: (o.intentOutputToken ?? INTENT.outputToken) as `0x${string}`,
                inputAmount: o.intentAmount ?? o.amount ?? 10000000n,
                minOutputAmount: o.minOutputAmount ?? 9893613n,
                deadline: o.deadline ?? 1794813264n,
                allowPartialFill: o.allowPartialFill ?? false,
                srcChain: o.srcChain ?? 30n,
                dstChain: o.dstChain ?? 23n,
                srcAddress: (o.srcAddress ?? WALLET).toLowerCase() as `0x${string}`,
                dstAddress: (o.dstAddress ?? WALLET).toLowerCase() as `0x${string}`,
                solver: (o.solver ?? NATIVE) as `0x${string}`,
                data: (o.intentData ?? "0x") as `0x${string}`,
            },
        ],
    });
}

function tradeData(o: TradeFixture = {}) {
    const amount = o.amount ?? 10000000n;
    const hubToken = (o.inputToken ?? INTENT.inputToken) as `0x${string}`;
    const hubCalls: Array<readonly [`0x${string}`, bigint, `0x${string}`]> = [
        [hubToken, 0n, approveData(o.hubSpender ?? HUB_INTENTS, o.hubApproveAmount ?? amount)],
        [(o.hubTarget ?? HUB_INTENTS) as `0x${string}`, o.hubCallValue ?? 0n, createIntentData(o)],
    ];
    if (o.extraHubCall) hubCalls.unshift([hubToken, 0n, approveData(ATTACKER, amount)]);
    const calls = encodeAbiParameters(parseAbiParameters("(address,uint256,bytes)[]"), [hubCalls]);
    return encodeFunctionData({
        abi: fixtureAbi,
        functionName: "transfer",
        args: [
            (o.token ?? BASE_USDC) as `0x${string}`,
            (o.hubWallet ?? INTENT.creator) as `0x${string}`,
            amount,
            calls,
        ],
    });
}

const TRADE_DATA = tradeData();

const intentsRoute = (data: string, intent: Record<string, unknown> = INTENT, extra: Record<string, unknown> = {}) => ({
    body: {
        tx: { from: WALLET, to: ASSET_MANAGER, value: "0", data, ...extra },
        intent,
        relayData: { address: INTENT.creator, payload: "0x1234" },
    },
});

type Route = { status?: number; body: unknown; headers?: Record<string, string> };

const SONIC_RPC = "https://rpc.soniclabs.com";
/** Hub wallet the mocked Sonic RPC returns for the wallet (factory and router alike). */
let rpcHubWallet: string = INTENT.creator;

function mockSodaxApi(routes: Record<string, Route>) {
    return vi.fn(async (url: string, init?: RequestInit) => {
        if (url.startsWith(SONIC_RPC)) {
            const { id } = JSON.parse(init?.body as string);
            return new Response(JSON.stringify({ jsonrpc: "2.0", id, result: pad(rpcHubWallet as `0x${string}`) }), {
                headers: { "content-type": "application/json" },
            });
        }
        const path = url.replace(BASE_URL, "").split("?")[0];
        const route = routes[`${init?.method ?? "GET"} ${path}`];
        if (!route) {
            return { ok: false, status: 404, text: async () => JSON.stringify({ message: "not found" }) };
        }
        const status = route.status ?? 200;
        return {
            ok: status >= 200 && status < 300,
            status,
            headers: new Headers(route.headers ?? {}),
            text: async () => JSON.stringify(route.body),
        };
    });
}

const defaultRoutes = (): Record<string, Route> => ({
    "GET /tokens/0x2105.base": { body: BASE_TOKENS },
    "GET /tokens/0xa4b1.arbitrum": { body: ARB_TOKENS },
    "GET /tokens/solana": { body: SOL_TOKENS },
    "POST /quote": { body: { quotedAmount: "9993549" } },
    "GET /deadline": { body: { deadline: "1794813264" } },
    "POST /intents": intentsRoute(TRADE_DATA),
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
        rpcHubWallet = INTENT.creator;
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

        it("encodes recipients exactly like the SODAX API calldata", () => {
            // Expected bytes were read from live POST /intents calldata on 2026-11-30.
            const vectors: Array<[string, string, string]> = [
                ["solana", SOLANA_RECIPIENT, SOLANA_RECIPIENT_BYTES],
                ["sui", `0x${"ab".repeat(32)}`, `0x${"ab".repeat(32)}`],
                [
                    "stellar",
                    "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
                    "0x0000001200000000000000003b9911380efe988ba0a8900eb1cfe44f366f7dbe946bed077240f7f624df15c5",
                ],
                ["near", "alice.near", "0x616c6963652e6e656172"],
                [
                    "injective-1",
                    "inj1dg6tm62uup53wn2kn97caeqfwt0sukx3qjk8rw",
                    "0x696e6a31646736746d36327575703533776e326b6e3937636165716677743073756b7833716a6b387277",
                ],
                ["0x1.icon", `hx${"12".repeat(20)}`, `0x00${"12".repeat(20)}`],
                [
                    "stacks",
                    "SP3031RGK734636C8KGW2Y76TEQBTVX59Q472EQH0",
                    "0x0516c030e21338c86199889c382f1cda75d7adf4a9b9",
                ],
                ["hedera", `0x${"22".repeat(20)}`, `0x${"22".repeat(20)}`],
                [
                    "bitcoin",
                    "BC1QAR0SRRR7XFKVY5L643LYDNW9RE59GTZZWF5MDQ",
                    `0x${Buffer.from("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq").toString("hex")}`,
                ],
            ];
            for (const [chain, address, bytes] of vectors) {
                expect(encodeSodaxRecipient(chain, address)).toBe(bytes);
            }
        });

        it("refuses recipients with a bad checksum or an unknown encoding", () => {
            expect(() =>
                encodeSodaxRecipient("stellar", "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVA"),
            ).toThrow(/checksum/);
            expect(() => encodeSodaxRecipient("stacks", "SP3031RGK734636C8KGW2Y76TEQBTVX59Q472EQH1")).toThrow(
                /checksum/,
            );
            expect(() => encodeSodaxRecipient("solana", "abc")).toThrow(/Solana/);
            expect(() => encodeSodaxRecipient("tron", "T1")).toThrow(/cannot be verified/);
        });

        it("accepts the live API calldata shape and the allowlisted contract", () => {
            const expected = {
                srcChainKey: "0x2105.base",
                dstChainKey: "0xa4b1.arbitrum",
                inputToken: BASE_USDC,
                inputAmount: 10000000n,
                minOutputAmount: 9893613n,
                deadline: 1794813264n,
                srcAddress: WALLET,
                dstAddress: WALLET,
                outputToken: ARB_USDC,
                hubWallet: INTENT.creator,
            };
            expect(assertTradeTx({ to: ASSET_MANAGER.toLowerCase(), data: TRADE_DATA }, expected)).toBe(ASSET_MANAGER);
            expect(() =>
                assertTradeTx({ to: ASSET_MANAGER, data: TRADE_DATA }, { ...expected, srcChainKey: "nowhere" }),
            ).toThrow(/No known SODAX trade contract/);
        });

        it("parses Retry-After in seconds or as a date", () => {
            expect(parseRetryAfter("3")).toBe(3000);
            expect(parseRetryAfter("1.5")).toBe(1500);
            expect(parseRetryAfter(new Date(Date.now() - 1000).toUTCString())).toBe(0);
            expect(parseRetryAfter("soon")).toBeUndefined();
            expect(parseRetryAfter(null)).toBeUndefined();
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
                data: TRADE_DATA,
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
                "POST /intents": intentsRoute(tradeData({ minOutputAmount: 9943581n }), {
                    ...INTENT,
                    minOutputAmount: "9943581",
                }),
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

        const NATIVE_TRADE_DATA = tradeData({
            token: NATIVE,
            inputToken: "0x70178089842Be7f8E4726b33F0D1569dB8021fAa",
            amount: 1000000000000000n,
        });

        it("sends native value and skips allowance checks for the native asset", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": intentsRoute(
                    NATIVE_TRADE_DATA,
                    { ...INTENT, inputAmount: "1000000000000000" },
                    { value: "1000000000000000" },
                ),
            });
            await trade(OPTIONS, mock.wallet, { ...args, inputToken: "ETH", amount: "0.001" });
            expect(mock.sendTransaction).toHaveBeenCalledTimes(1);
            expect(mock.sendTransaction).toHaveBeenCalledWith({
                to: ASSET_MANAGER,
                data: NATIVE_TRADE_DATA,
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
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": intentsRoute(
                    tradeData({ dstChain: 1n, dstAddress: SOLANA_RECIPIENT_BYTES, intentOutputToken: SOLANA_USDC_HUB }),
                    {
                        ...INTENT,
                        dstAddress: SOLANA_RECIPIENT_BYTES,
                    },
                ),
            });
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

        it("refuses an approval whose spender is not the allowlisted SODAX contract", async () => {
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
                "POST /intents": intentsRoute(TRADE_DATA, INTENT, { from: ASSET_MANAGER }),
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/not from the wallet address/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses a token trade transaction that sends native value", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": intentsRoute(TRADE_DATA, INTENT, { value: "5" }),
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

        it("waits for the approval onchain and does not relay an unconfirmed trade when the wallet reports no status", async () => {
            mock.sendTransaction.mockImplementation(async (tx: { data: string }) => ({
                hash: tx.data.startsWith("0x095ea7b3") ? APPROVE_HASH : TX_HASH,
            }));
            mock.read.mockResolvedValueOnce({ value: 0n }).mockResolvedValue({ value: 10000000n });
            const result = await trade(OPTIONS, mock.wallet, args);
            expect(mock.read).toHaveBeenCalledTimes(2);
            expect(mock.sendTransaction).toHaveBeenCalledTimes(2);
            expect(result).toMatchObject({ status: "sent_unconfirmed", txHash: TX_HASH });
            expect(result.message).toContain("Do NOT call sodax_trade again");
            expect(result.message).toContain("pending proposal");
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/submit-tx"))).toBe(false);
        });

        it("treats any wallet status other than success as a failure", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            mock.sendTransaction.mockResolvedValueOnce({ hash: TX_HASH, status: "failure" });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/reverted \(status failure\)/);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/submit-tx"))).toBe(false);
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

        const submitCalls = () => fetchMock.mock.calls.filter(([url]) => (url as string).endsWith("/submit-tx"));

        it("does not retry the hand-off on a client error", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /allowance/check": { body: { valid: true } },
                "POST /submit-tx": { status: 400, body: { message: "bad request" } },
            });
            const result = await trade({ ...OPTIONS, submitAttempts: 5 }, mock.wallet, args);
            expect(result).toMatchObject({ status: "sent_not_relayed", txHash: TX_HASH });
            expect(submitCalls()).toHaveLength(1);
        });

        it("treats a 200 hand-off answer with success false as a failure", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /allowance/check": { body: { valid: true } },
                "POST /submit-tx": { body: { success: false, message: "rejected" } },
            });
            const result = await trade({ ...OPTIONS, submitAttempts: 5 }, mock.wallet, args);
            expect(result).toMatchObject({ status: "sent_not_relayed" });
            expect(result.message).toContain("rejected");
            expect(submitCalls()).toHaveLength(1);
        });

        it("honors Retry-After on a 503 hand-off answer", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            const realFetch = fetchMock.getMockImplementation();
            let calls = 0;
            fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
                if (url.endsWith("/submit-tx") && calls++ === 0) {
                    return {
                        ok: false,
                        status: 503,
                        headers: new Headers({ "retry-after": "0" }),
                        text: async () => JSON.stringify({ message: "busy" }),
                    };
                }
                return realFetch?.(url, init);
            });
            // A 60 s backoff would time the test out; Retry-After: 0 must win.
            const result = await trade({ ...OPTIONS, submitRetryDelayMs: 60_000 }, mock.wallet, args);
            expect(calls).toBe(2);
            expect(result.status).toBe("submitted");
        });

        it("returns unknown_if_sent for a wallet result without an onchain hash", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            mock.sendTransaction.mockResolvedValueOnce({ hash: "" });
            const result = await trade(OPTIONS, mock.wallet, args);
            expect(result).toMatchObject({ status: "unknown_if_sent" });
            expect(result.error).toMatch(/no onchain transaction hash/);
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
                    "POST /intents": intentsRoute(TRADE_DATA, { ...INTENT, [field]: value }),
                });
                await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(
                    new RegExp(`does not match the request: ${field}`),
                );
                expect(mock.sendTransaction).not.toHaveBeenCalled();
            });
        }

        it("refuses a trade transaction to a contract that is not the SODAX asset manager", async () => {
            useRoutes({ ...defaultRoutes(), "POST /intents": intentsRoute(TRADE_DATA, INTENT, { to: ATTACKER }) });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/not the SODAX contract/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("sends no approval when the trade transaction targets another contract", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /intents": intentsRoute(TRADE_DATA, INTENT, { to: ATTACKER }),
                "POST /approve": {
                    body: { tx: { from: WALLET, to: BASE_USDC, value: "0", data: approveData(ATTACKER, 10000000n) } },
                },
            });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/not the SODAX contract/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/approve"))).toBe(false);
        });

        for (const [name, fixture, error] of [
            ["input amount", { amount: 1n, intentAmount: 10000000n }, /input amount/],
            ["intent input amount", { intentAmount: 1n }, /intent input amount/],
            ["recipient", { dstAddress: ATTACKER }, /recipient/],
            ["input token", { token: ARB_USDC }, /input token/],
            ["minimum output", { minOutputAmount: 1n }, /minimum output amount/],
            ["destination network", { dstChain: 1n }, /destination network/],
            ["sender", { srcAddress: ATTACKER }, /sender/],
            ["hub approval spender", { hubSpender: ATTACKER }, /hub approval/],
            ["hub call target", { hubTarget: ATTACKER }, /hub intents call/],
            ["hub wallet in the transfer", { hubWallet: ATTACKER }, /hub wallet/],
            ["hub wallet and intent creator together", { hubWallet: ATTACKER, creator: ATTACKER }, /hub wallet/],
            ["intent creator", { creator: ATTACKER }, /intent creator/],
            ["intent input token", { inputToken: ATTACKER }, /hub approval|intent input token/],
            ["intent output token", { intentOutputToken: ATTACKER }, /intent output token/],
            ["deadline", { deadline: 1n }, /deadline/],
            ["partial fill flag", { allowPartialFill: true }, /partial fill/],
            ["solver", { solver: ATTACKER }, /solver/],
            ["intent data", { intentData: "0x1234" }, /intent data/],
            ["source network", { srcChain: 1n }, /source network/],
            ["hub call value", { hubCallValue: 1n }, /hub intents call/],
            ["hub approval amount", { hubApproveAmount: 2n ** 255n }, /hub approval/],
            ["number of hub calls", { extraHubCall: true }, /hub calls/],
        ] as const) {
            it(`refuses trade calldata with a tampered ${name}`, async () => {
                useRoutes({ ...defaultRoutes(), "POST /intents": intentsRoute(tradeData(fixture as TradeFixture)) });
                await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(error);
                expect(mock.sendTransaction).not.toHaveBeenCalled();
            });
        }

        it("refuses a trade when the hub wallet read on Sonic differs from the calldata", async () => {
            rpcHubWallet = ATTACKER;
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/hub wallet/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("reads the hub wallet from the Sonic wallet factory with the source chain ID and wallet", async () => {
            await trade(OPTIONS, mock.wallet, args);
            const rpc = fetchMock.mock.calls.find(([url]) => (url as string).startsWith(SONIC_RPC));
            const { params } = JSON.parse((rpc?.[1] as RequestInit).body as string);
            expect(params[0].to.toLowerCase()).toBe("0xa0ed3047d358648f2c0583b415cffca571fdb544");
            expect(params[0].data).toBe(
                encodeFunctionData({
                    abi: parseAbi(["function getDeployedAddress(uint256 chainId, bytes user) view returns (address)"]),
                    functionName: "getDeployedAddress",
                    args: [30n, WALLET.toLowerCase() as `0x${string}`],
                }),
            );
        });

        it("sends the hub wallet read to the configured sonicRpcUrl", async () => {
            await expect(
                trade({ ...OPTIONS, sonicRpcUrl: "https://sonic.example" }, mock.wallet, args),
            ).rejects.toThrow();
            expect(fetchMock.mock.calls.some(([url]) => (url as string).startsWith("https://sonic.example"))).toBe(
                true,
            );
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("signs nothing when the Sonic RPC fails", async () => {
            const routed = fetchMock.getMockImplementation();
            fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
                url.startsWith(SONIC_RPC) ? Promise.reject(new TypeError("fetch failed")) : routed?.(url, init),
            );
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/fetch failed|HTTP request failed/);
            expect(fetchMock.mock.calls.some(([url]) => (url as string).startsWith(SONIC_RPC))).toBe(true);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses tokens missing from the SODAX token list before building the intent", async () => {
            const unknown = "0x1234567890123456789012345678901234567890";
            useRoutes({
                ...defaultRoutes(),
                "GET /tokens/0x2105.base": { body: [...BASE_TOKENS, { symbol: "NEW", decimals: 6, address: unknown }] },
            });
            await expect(trade(OPTIONS, mock.wallet, { ...args, inputToken: "NEW" })).rejects.toThrow(
                /not in the SODAX token list/,
            );
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/intents"))).toBe(false);
        });

        it("returns unknown_if_sent without a hash when the wallet throws while sending the trade", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            mock.sendTransaction.mockRejectedValueOnce(new Error("receipt timeout"));
            const result = await trade(OPTIONS, mock.wallet, args);
            expect(result).toMatchObject({ status: "unknown_if_sent", error: "receipt timeout" });
            expect(result.message).toContain("Do NOT call sodax_trade again");
            expect(fetchMock.mock.calls.some(([url]) => (url as string).endsWith("/submit-tx"))).toBe(false);
        });

        it("stops retrying when Retry-After is longer than 30 seconds", async () => {
            useRoutes({
                ...defaultRoutes(),
                "POST /allowance/check": { body: { valid: true } },
                "POST /submit-tx": { status: 503, body: { message: "busy" }, headers: { "retry-after": "120" } },
            });
            const result = await trade({ ...OPTIONS, submitAttempts: 5 }, mock.wallet, args);
            expect(result).toMatchObject({ status: "sent_not_relayed" });
            expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith("/submit-tx"))).toHaveLength(1);
        });

        it("does not retry a 200 hand-off answer that is not JSON", async () => {
            useRoutes({ ...defaultRoutes(), "POST /allowance/check": { body: { valid: true } } });
            const routed = fetchMock.getMockImplementation();
            fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
                url.endsWith("/submit-tx")
                    ? { ok: true, status: 200, headers: new Headers(), text: async () => "<html>" }
                    : routed?.(url, init),
            );
            const result = await trade({ ...OPTIONS, submitAttempts: 5 }, mock.wallet, args);
            expect(result).toMatchObject({ status: "sent_not_relayed" });
            expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith("/submit-tx"))).toHaveLength(1);
        });

        it("refuses calldata that is not a SODAX create-intent call", async () => {
            useRoutes({ ...defaultRoutes(), "POST /intents": intentsRoute(approveData(ATTACKER, 1n)) });
            await expect(trade(OPTIONS, mock.wallet, args)).rejects.toThrow(/could not be decoded/);
            expect(mock.sendTransaction).not.toHaveBeenCalled();
        });

        it("refuses destinations whose recipient encoding cannot be verified", async () => {
            await expect(
                trade(OPTIONS, mock.wallet, {
                    ...args,
                    destinationChainKey: "tron",
                    destinationAddress: `T${"1".repeat(33)}`,
                }),
            ).rejects.toThrow(/cannot be verified/);
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("trades from Sonic, where the transaction calls the hub intents contract directly", async () => {
            const SONIC_USDC = "0x29219dd400f2Bf60E5a23d13Be72B486D4038894";
            rpcHubWallet = SONIC_ROUTER_WALLET;
            const data = createIntentData({ srcChain: 146n, inputToken: SONIC_USDC, creator: SONIC_ROUTER_WALLET });
            useRoutes({
                ...defaultRoutes(),
                "GET /tokens/sonic": { body: [{ symbol: "USDC", decimals: 6, address: SONIC_USDC }] },
                "POST /intents": intentsRoute(data, INTENT, { to: HUB_INTENTS }),
                "POST /approve": {
                    body: {
                        tx: { from: WALLET, to: SONIC_USDC, value: "0", data: approveData(HUB_INTENTS, 10000000n) },
                    },
                },
            });
            const sonic = mockWallet(146);
            sonic.sendTransaction.mockImplementation(async () => ({ hash: TX_HASH, status: "success" }));
            const result = await trade(OPTIONS, sonic.wallet, args);
            expect(result.status).toBe("submitted");
            expect(sonic.sendTransaction).toHaveBeenLastCalledWith({ to: HUB_INTENTS, data, value: 0n });
            const rpc = fetchMock.mock.calls.find(([url]) => (url as string).startsWith(SONIC_RPC));
            expect(JSON.parse((rpc?.[1] as RequestInit).body as string).params[0].to.toLowerCase()).toBe(
                "0xc67c3e55c665e78b25dc9829b3aa5af47d914733",
            );
        });

        for (const [name, fixture, error] of [
            ["input token", { inputToken: ARB_USDC }, /input token/],
            ["creator", { creator: ATTACKER }, /intent creator/],
        ] as const) {
            it(`refuses a Sonic trade with a tampered ${name}`, async () => {
                const SONIC_USDC = "0x29219dd400f2Bf60E5a23d13Be72B486D4038894";
                rpcHubWallet = SONIC_ROUTER_WALLET;
                const data = createIntentData(
                    Object.assign({ srcChain: 146n, inputToken: SONIC_USDC, creator: SONIC_ROUTER_WALLET }, fixture),
                );
                useRoutes({
                    ...defaultRoutes(),
                    "GET /tokens/sonic": { body: [{ symbol: "USDC", decimals: 6, address: SONIC_USDC }] },
                    "POST /intents": intentsRoute(data, INTENT, { to: HUB_INTENTS }),
                });
                const sonic = mockWallet(146);
                await expect(trade(OPTIONS, sonic.wallet, args)).rejects.toThrow(error);
                expect(sonic.sendTransaction).not.toHaveBeenCalled();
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
