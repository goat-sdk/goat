import type { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import {
    APPROVAL_POLL_INTERVAL_MS,
    APPROVAL_POLL_TIMEOUT_MS,
    DEFAULT_DEADLINE_OFFSET_SECONDS,
    DEFAULT_SLIPPAGE_BPS,
    SODAX_ANY_SOLVER,
    SODAX_EVM_CHAIN_KEY_SET,
    SUBMIT_TX_ATTEMPTS,
    SUBMIT_TX_RETRY_DELAY_MS,
} from "./constants";
import type {
    SodaxApproveResponse,
    SodaxCreateIntentRequest,
    SodaxCreateIntentResponse,
    SodaxEvmTx,
    SodaxIntent,
    SodaxQuoteRequest,
    SodaxQuoteResponse,
    SodaxSubmitTxStatusResponse,
    SodaxToken,
    SodaxTokensByChain,
} from "./types";
import {
    SodaxApiError,
    type SodaxRequestOptions,
    applySlippage,
    assertApprovalTx,
    assertTxFromWallet,
    findToken,
    getSodaxChainKey,
    isNativeToken,
    sodaxRequest,
    txValue,
} from "./utils";
import { SONIC_RPC_URL, assertTradeTx, encodeSodaxRecipient, fetchHubWallet, getHubAsset } from "./verify";

/**
 * The wallet methods the SODAX tools use.
 */
export type SodaxWallet = Pick<EVMWalletClient, "getAddress" | "getChain" | "sendTransaction" | "read">;

/**
 * Settings for the SODAX tools.
 */
export interface SodaxActionOptions extends SodaxRequestOptions {
    /** How long to wait for an approval to be visible onchain. */
    approvalPollTimeoutMs?: number;
    /** Interval between onchain allowance checks. */
    approvalPollIntervalMs?: number;
    /** How many times to try handing a sent trade to SODAX. */
    submitAttempts?: number;
    /** Delay before the first retry of the hand-off; doubles each retry. */
    submitRetryDelayMs?: number;
    /** Sonic RPC URL used to read the wallet's hub wallet. Defaults to https://rpc.soniclabs.com. */
    sonicRpcUrl?: string;
}

export interface GetSupportedTokensArgs {
    chainKey?: string;
}

export interface GetQuoteArgs {
    inputToken: string;
    outputToken: string;
    destinationChainKey?: string;
    amount: string;
}

export interface TradeArgs extends GetQuoteArgs {
    destinationAddress?: string;
    slippageBps?: number;
}

export interface GetTradeStatusArgs {
    txHash: string;
    sourceChainKey?: string;
}

const IN_PROGRESS_STATUSES = new Set(["pending", "relaying", "relayed", "posting_execution", "posted_execution"]);

/**
 * Gets the SODAX chain key of the wallet's current network.
 *
 * @param wallet - The EVM wallet.
 * @returns The SODAX chain key.
 */
export function getSourceChainKey(wallet: SodaxWallet): string {
    const { id } = wallet.getChain();
    const chainKey = getSodaxChainKey(Number(id));
    if (!chainKey) {
        throw new Error(`SODAX does not support trades from chain ID ${id}`);
    }
    return chainKey;
}

/**
 * Gets the tokens SODAX supports on a network.
 *
 * @param options - API options.
 * @param chainKey - The SODAX chain key.
 * @returns The supported tokens.
 */
async function fetchTokens(options: SodaxRequestOptions, chainKey: string): Promise<SodaxToken[]> {
    const tokens = await sodaxRequest<SodaxToken[]>(options, `/tokens/${encodeURIComponent(chainKey)}`);
    if (!Array.isArray(tokens) || tokens.length === 0) {
        throw new Error(
            `SODAX has no tokens on ${chainKey}. Use sodax_get_supported_tokens with chainKey 'all' to list valid chain keys`,
        );
    }
    return tokens;
}

/**
 * Converts a whole-unit amount to base units, refusing more decimals than the token has.
 */
function toBaseUnits(amount: string, token: SodaxToken): bigint {
    const fraction = (amount.split(".")[1] ?? "").replace(/0+$/, "");
    if (fraction.length > token.decimals) {
        throw new Error(`${token.symbol} has ${token.decimals} decimals; ${amount} has more`);
    }
    const value = parseUnits(amount, token.decimals);
    if (value <= 0n) {
        throw new Error("Amount must be greater than zero");
    }
    return value;
}

/**
 * Resolves the input and output tokens of a trade.
 */
async function resolveTokens(
    options: SodaxRequestOptions,
    srcChainKey: string,
    dstChainKey: string,
    inputQuery: string,
    outputQuery: string,
): Promise<{ inputToken: SodaxToken; outputToken: SodaxToken }> {
    const srcTokens = await fetchTokens(options, srcChainKey);
    const dstTokens = dstChainKey === srcChainKey ? srcTokens : await fetchTokens(options, dstChainKey);
    return {
        inputToken: findToken(srcTokens, inputQuery, srcChainKey),
        outputToken: findToken(dstTokens, outputQuery, dstChainKey),
    };
}

/**
 * Fetches a quote from the SODAX API.
 *
 * @returns The quoted output amount in the output token's smallest unit.
 */
async function fetchQuote(
    options: SodaxRequestOptions,
    srcChainKey: string,
    dstChainKey: string,
    inputToken: SodaxToken,
    outputToken: SodaxToken,
    inputAmount: bigint,
): Promise<bigint> {
    const request: SodaxQuoteRequest = {
        tokenSrc: inputToken.address,
        tokenSrcChainKey: srcChainKey,
        tokenDst: outputToken.address,
        tokenDstChainKey: dstChainKey,
        amount: inputAmount.toString(),
        quoteType: "exact_input",
    };
    const quote = await sodaxRequest<SodaxQuoteResponse>(options, "/quote", request);
    if (!quote.quotedAmount || !/^\d+$/.test(String(quote.quotedAmount))) {
        throw new Error("SODAX API returned no quoted amount");
    }
    return BigInt(quote.quotedAmount);
}

/**
 * Sends a transaction built by the SODAX API.
 *
 * Wallets such as the viem and Lit wallets wait for the receipt and report its status. Wallets that
 * return without a status (e.g. Safe) leave `confirmed` false.
 *
 * @returns The transaction hash and whether the wallet confirmed it onchain.
 * @throws When the wallet reports a status other than success.
 */
async function sendTx(
    wallet: SodaxWallet,
    tx: SodaxEvmTx,
    label: string,
): Promise<{ hash: string; confirmed: boolean }> {
    const result: { hash: string; status?: string } = await wallet.sendTransaction({
        to: tx.to,
        data: tx.data as `0x${string}`,
        value: txValue(tx),
    });
    if (!/^0x[0-9a-fA-F]{64}$/.test(result?.hash ?? "")) {
        throw new Error(`The wallet returned no onchain transaction hash for the ${label} transaction`);
    }
    if (result.status !== undefined && result.status !== "success") {
        throw new TxRevertedError(`The ${label} transaction ${result.hash} reverted (status ${result.status})`);
    }
    return { hash: result.hash, confirmed: result.status === "success" };
}

/** The wallet reported the transaction's receipt with a status other than success. */
class TxRevertedError extends Error {}

/**
 * Whether a failed `/submit-tx` call may be retried: rate limits (429), server errors (5xx), and
 * network failures or timeouts from `fetch`. Anything else, such as a non-JSON answer, is final.
 */
function isRetryable(error: unknown): boolean {
    if (error instanceof SodaxApiError) return error.status === 429 || error.status >= 500;
    const name = (error as { name?: string } | undefined)?.name;
    return error instanceof TypeError || name === "AbortError" || name === "TimeoutError";
}

/** Longest wait between hand-off attempts. A longer `Retry-After` ends the retries. */
const MAX_RETRY_AFTER_MS = 30_000;

/**
 * Hands a sent intent transaction to SODAX for relaying. The route is idempotent on
 * (txHash, srcChainKey), so rate limits (429), server errors (5xx) and network errors are retried
 * with backoff, honoring `Retry-After` up to 30 seconds (a longer one ends the retries). Other
 * errors, and a 200 answer with `success: false`, fail at once.
 */
async function submitTx(options: SodaxActionOptions, body: unknown): Promise<void> {
    const attempts = options.submitAttempts ?? SUBMIT_TX_ATTEMPTS;
    const baseDelayMs = options.submitRetryDelayMs ?? SUBMIT_TX_RETRY_DELAY_MS;
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await sodaxRequest<{ success?: boolean; message?: string }>(options, "/submit-tx", body);
            if (response?.success === false) {
                throw new Error(
                    `SODAX API /submit-tx did not accept the transaction: ${response.message ?? "no reason given"}`,
                );
            }
            return;
        } catch (error) {
            if (attempt >= attempts || !isRetryable(error)) throw error;
            const retryAfterMs = error instanceof SodaxApiError ? error.retryAfterMs : undefined;
            if (retryAfterMs !== undefined && retryAfterMs > MAX_RETRY_AFTER_MS) throw error;
            const delayMs = Math.min(retryAfterMs ?? baseDelayMs * 2 ** (attempt - 1), MAX_RETRY_AFTER_MS);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }
}

/**
 * Checks that the intent built by the SODAX API matches what was requested.
 */
function assertIntentMatches(intent: SodaxIntent, request: SodaxCreateIntentRequest, dstIsEvm: boolean): void {
    const mismatches: string[] = [];
    if (intent.srcAddress?.toLowerCase() !== request.srcAddress.toLowerCase()) mismatches.push("srcAddress");
    if (dstIsEvm && intent.dstAddress?.toLowerCase() !== request.dstAddress.toLowerCase()) {
        mismatches.push("dstAddress");
    }
    if (String(intent.inputAmount) !== request.inputAmount) mismatches.push("inputAmount");
    if (String(intent.minOutputAmount) !== request.minOutputAmount) mismatches.push("minOutputAmount");
    if (String(intent.deadline) !== request.deadline) mismatches.push("deadline");
    if (intent.solver?.toLowerCase() !== request.solver.toLowerCase()) mismatches.push("solver");
    if (intent.allowPartialFill !== false) mismatches.push("allowPartialFill");
    if (mismatches.length > 0) {
        throw new Error(`SODAX API returned an intent that does not match the request: ${mismatches.join(", ")}`);
    }
}

/**
 * Waits until the wallet's allowance for the trade contract covers the input amount. Wallets such
 * as the viem wallet wait for receipts, so this normally passes on the first read.
 */
async function waitForAllowance(
    options: SodaxActionOptions,
    wallet: SodaxWallet,
    tokenAddress: string,
    spender: string,
    amount: bigint,
): Promise<void> {
    const timeoutMs = options.approvalPollTimeoutMs ?? APPROVAL_POLL_TIMEOUT_MS;
    const intervalMs = options.approvalPollIntervalMs ?? APPROVAL_POLL_INTERVAL_MS;
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        const { value } = await wallet.read({
            address: tokenAddress,
            abi: erc20Abi,
            functionName: "allowance",
            args: [wallet.getAddress(), spender],
        });
        if (BigInt(value as bigint) >= amount) {
            return;
        }
        if (Date.now() >= deadline) {
            throw new Error(`The approval of ${tokenAddress} for ${spender} is not visible onchain yet`);
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
}

/**
 * Lists the tokens SODAX can trade on a network, or on every network.
 */
export async function getSupportedTokens(
    options: SodaxRequestOptions,
    wallet: SodaxWallet,
    args: GetSupportedTokensArgs,
) {
    if (args.chainKey?.toLowerCase() === "all") {
        const byChain = await sodaxRequest<SodaxTokensByChain>(options, "/tokens");
        return {
            chains: Object.keys(byChain),
            tokens: Object.fromEntries(
                Object.entries(byChain).map(([chainKey, tokens]) => [
                    chainKey,
                    tokens.map((token) => ({ symbol: token.symbol, address: token.address, decimals: token.decimals })),
                ]),
            ),
        };
    }

    const chainKey = args.chainKey ?? getSourceChainKey(wallet);
    const tokens = await fetchTokens(options, chainKey);
    return {
        chainKey,
        tokens: tokens.map((token) => ({
            symbol: token.symbol,
            name: token.name,
            address: token.address,
            decimals: token.decimals,
        })),
    };
}

/**
 * Quotes a trade from the wallet's current network. Read-only.
 */
export async function getQuote(options: SodaxRequestOptions, wallet: SodaxWallet, args: GetQuoteArgs) {
    const srcChainKey = getSourceChainKey(wallet);
    const dstChainKey = args.destinationChainKey ?? srcChainKey;
    const { inputToken, outputToken } = await resolveTokens(
        options,
        srcChainKey,
        dstChainKey,
        args.inputToken,
        args.outputToken,
    );
    const inputAmount = toBaseUnits(args.amount, inputToken);
    const quotedAmount = await fetchQuote(options, srcChainKey, dstChainKey, inputToken, outputToken, inputAmount);

    return {
        sourceChainKey: srcChainKey,
        destinationChainKey: dstChainKey,
        inputToken: { symbol: inputToken.symbol, address: inputToken.address, decimals: inputToken.decimals },
        outputToken: { symbol: outputToken.symbol, address: outputToken.address, decimals: outputToken.decimals },
        inputAmount: args.amount,
        inputAmountBaseUnits: inputAmount.toString(),
        expectedOutput: formatUnits(quotedAmount, outputToken.decimals),
        expectedOutputBaseUnits: quotedAmount.toString(),
    };
}

/**
 * Executes a SODAX trade from the wallet's current network to the same or another network.
 */
export async function trade(options: SodaxActionOptions, wallet: SodaxWallet, args: TradeArgs) {
    const srcChainKey = getSourceChainKey(wallet);
    const dstChainKey = args.destinationChainKey ?? srcChainKey;
    const walletAddress = wallet.getAddress();

    const dstAddress =
        args.destinationAddress ?? (SODAX_EVM_CHAIN_KEY_SET.has(dstChainKey) ? walletAddress : undefined);
    if (!dstAddress) {
        throw new Error(
            `destinationAddress is required when trading to ${dstChainKey}, because it is not an EVM network the wallet can receive on`,
        );
    }
    // Refuses recipients the plugin cannot encode, so their calldata could not be checked.
    encodeSodaxRecipient(dstChainKey, dstAddress);

    const { inputToken, outputToken } = await resolveTokens(
        options,
        srcChainKey,
        dstChainKey,
        args.inputToken,
        args.outputToken,
    );
    const inputAmount = toBaseUnits(args.amount, inputToken);
    // Refuses tokens whose hub token is unknown, since the intent could not be checked.
    getHubAsset(srcChainKey, inputToken.address);
    getHubAsset(dstChainKey, outputToken.address);

    const quotedAmount = await fetchQuote(options, srcChainKey, dstChainKey, inputToken, outputToken, inputAmount);
    const minOutputAmount = applySlippage(quotedAmount, args.slippageBps ?? DEFAULT_SLIPPAGE_BPS);
    if (minOutputAmount <= 0n) {
        throw new Error(`The quoted output for ${args.amount} ${inputToken.symbol} is too small`);
    }

    const { deadline } = await sodaxRequest<{ deadline: string | number }>(
        options,
        `/deadline?offsetSeconds=${DEFAULT_DEADLINE_OFFSET_SECONDS}`,
    );

    const intentRequest: SodaxCreateIntentRequest = {
        srcChainKey,
        dstChainKey,
        inputToken: inputToken.address,
        outputToken: outputToken.address,
        inputAmount: inputAmount.toString(),
        minOutputAmount: minOutputAmount.toString(),
        deadline: String(deadline),
        allowPartialFill: false,
        srcAddress: walletAddress,
        dstAddress,
        solver: SODAX_ANY_SOLVER,
        data: "0x",
    };

    // Build the trade transaction first so the approval can be checked against its target.
    const created = await sodaxRequest<SodaxCreateIntentResponse>(options, "/intents", intentRequest);
    assertTxFromWallet(created.tx, walletAddress, "trade");
    if (!created.intent || !created.relayData?.payload) {
        throw new Error("SODAX API did not return the intent and relay data");
    }
    assertIntentMatches(created.intent, intentRequest, SODAX_EVM_CHAIN_KEY_SET.has(dstChainKey));
    // Decode the calldata: the right contract, hub wallet, tokens, amounts, deadline, networks and recipient.
    const hubWallet = await fetchHubWallet(srcChainKey, walletAddress, options.sonicRpcUrl ?? SONIC_RPC_URL);
    const tradeContract = assertTradeTx(created.tx, {
        srcChainKey,
        dstChainKey,
        inputToken: inputToken.address,
        outputToken: outputToken.address,
        hubWallet,
        inputAmount,
        minOutputAmount,
        deadline: BigInt(intentRequest.deadline),
        srcAddress: walletAddress,
        dstAddress,
    });
    const expectedValue = isNativeToken(inputToken) ? inputAmount : 0n;
    if (txValue(created.tx) !== expectedValue) {
        throw new Error(
            `SODAX trade transaction value ${txValue(created.tx)} does not match the expected ${expectedValue}`,
        );
    }

    const approvalHashes: string[] = [];
    if (!isNativeToken(inputToken)) {
        const allowance = await sodaxRequest<{ valid: boolean }>(options, "/allowance/check", intentRequest);
        if (!allowance.valid) {
            const approval = await sodaxRequest<SodaxApproveResponse>(options, "/approve", intentRequest);
            for (const [label, tx, amount] of [
                ["allowance reset", approval.resetTx, 0n],
                ["approval", approval.tx, inputAmount],
            ] as const) {
                if (!tx) continue;
                assertTxFromWallet(tx, walletAddress, label);
                assertApprovalTx(tx, inputToken.address, tradeContract, amount);
                approvalHashes.push((await sendTx(wallet, tx, label)).hash);
            }
            await waitForAllowance(options, wallet, inputToken.address, tradeContract, inputAmount);
        }
    }

    let sent: { hash: string; confirmed: boolean };
    try {
        sent = await sendTx(wallet, created.tx, "trade");
    } catch (error) {
        // A reverted receipt proves the trade failed onchain; nothing is locked.
        if (error instanceof TxRevertedError) throw error;
        // Otherwise the wallet may have broadcast before failing (e.g. a receipt timeout), and there is no hash to check.
        const reason = error instanceof Error ? error.message : String(error);
        return {
            status: "unknown_if_sent",
            approvalTxHashes: approvalHashes,
            sourceChainKey: srcChainKey,
            destinationChainKey: dstChainKey,
            error: reason,
            message: `Sending the intent transaction on ${srcChainKey} failed (${reason}), and it may still have been broadcast. Do NOT call sodax_trade again for this trade. Check the wallet's recent transactions on ${srcChainKey} first; if a SODAX intent transaction is there, follow it with sodax_get_trade_status.`,
        };
    }
    const txHash = sent.hash;
    const notRelayed = (reason: string) => ({
        status: "sent_not_relayed",
        txHash,
        approvalTxHashes: approvalHashes,
        sourceChainKey: srcChainKey,
        destinationChainKey: dstChainKey,
        error: reason,
        message: `The intent transaction ${txHash} was sent on ${srcChainKey}, but it was not handed to SODAX for relaying (${reason}). Do NOT call sodax_trade again for this trade. Check it with sodax_get_trade_status (txHash ${txHash}, sourceChainKey ${srcChainKey}); if it stays not found, the intent can be cancelled on SODAX to recover the funds.`,
    });
    if (!sent.confirmed) {
        // Without a receipt the hash may not be an onchain transaction at all (e.g. a Safe proposal).
        return {
            status: "sent_unconfirmed",
            txHash,
            approvalTxHashes: approvalHashes,
            sourceChainKey: srcChainKey,
            destinationChainKey: dstChainKey,
            message: `The wallet returned ${txHash} for the intent transaction on ${srcChainKey} without confirming it onchain; it may be a pending proposal rather than a transaction. It was not handed to SODAX for relaying. Do NOT call sodax_trade again for this trade. sodax_trade needs a wallet that waits for receipts, such as the viem wallet.`,
        };
    }

    try {
        await submitTx(options, {
            txHash,
            srcChainKey,
            walletAddress,
            intent: created.intent,
            relayData: created.relayData.payload,
        });
    } catch (error) {
        // The intent transaction is onchain; never let the agent lose its hash or trade again.
        return notRelayed(error instanceof Error ? error.message : String(error));
    }

    return {
        status: "submitted",
        txHash,
        approvalTxHashes: approvalHashes,
        sourceChainKey: srcChainKey,
        destinationChainKey: dstChainKey,
        inputAmount: `${args.amount} ${inputToken.symbol}`,
        expectedOutput: `${formatUnits(quotedAmount, outputToken.decimals)} ${outputToken.symbol}`,
        minimumOutput: `${formatUnits(minOutputAmount, outputToken.decimals)} ${outputToken.symbol}`,
        recipient: dstAddress,
        message: `A solver fills the intent on ${dstChainKey} asynchronously. Use sodax_get_trade_status with txHash ${txHash} and sourceChainKey ${srcChainKey} to follow it.`,
    };
}

/**
 * Gets the status of a SODAX trade from its source transaction hash.
 */
export async function getTradeStatus(options: SodaxRequestOptions, wallet: SodaxWallet, args: GetTradeStatusArgs) {
    const srcChainKey = args.sourceChainKey ?? getSourceChainKey(wallet);
    const response = await sodaxRequest<SodaxSubmitTxStatusResponse>(
        options,
        `/submit-tx/status?txHash=${encodeURIComponent(args.txHash)}&srcChainKey=${encodeURIComponent(srcChainKey)}`,
    );
    const data = response.data ?? {};
    const status = data.status ?? "unknown";

    let message: string;
    if (status === "solved") {
        message = "A solver filled the intent; funds on the destination network can take a few minutes to arrive.";
    } else if (status === "failed") {
        message = `The trade failed: ${data.userMessage ?? data.failureReason ?? "no reason given"}.`;
        if (data.intentCancelled !== true) {
            message +=
                " The intent may still be open and the funds stay locked until it is cancelled, e.g. from the SODAX app (https://sodax.com) with the same wallet.";
        }
    } else if (IN_PROGRESS_STATUSES.has(status)) {
        message = "The trade is still in progress. Check again in a few seconds.";
    } else {
        message = "The status is unknown. Check again in a few seconds.";
    }

    return {
        txHash: args.txHash,
        sourceChainKey: srcChainKey,
        status,
        message,
        hubIntentTxHash: data.result?.dstIntentTxHash,
        fillTxHash: data.result?.fillTxHash,
    };
}
