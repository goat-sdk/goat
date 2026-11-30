import { Tool } from "@goat-sdk/core";
import { EVMWalletClient } from "@goat-sdk/wallet-evm";
import {
    GetQuoteParameters,
    GetSupportedTokensParameters,
    GetTradeStatusParameters,
    TradeParameters,
} from "./parameters";
import { type SodaxActionOptions, getQuote, getSupportedTokens, getTradeStatus, trade } from "./sodax.actions";

export class SodaxService {
    constructor(private readonly options: SodaxActionOptions) {}

    @Tool({
        name: "sodax_get_supported_tokens",
        description:
            "List the tokens that can be traded through the SODAX API, with symbol, address and decimals. Defaults to the wallet's current network; pass a SODAX chain key such as 'solana' or '0xa4b1.arbitrum', or 'all' to list every network. Use it to find token addresses and destination networks before quoting or trading. Never assume a token has the same address on two networks.",
    })
    async getSupportedTokens(walletClient: EVMWalletClient, parameters: GetSupportedTokensParameters) {
        return getSupportedTokens(this.options, walletClient, parameters);
    }

    @Tool({
        name: "sodax_get_quote",
        description:
            "Get a quote for a SODAX trade from the wallet's current network to the same or another network, e.g. 10 USDC on Base to USDC on Solana or Arbitrum. Tokens can be given by symbol or address and the amount in whole units. Read-only: sends no transaction. The quote is the expected output before slippage.",
    })
    async getQuote(walletClient: EVMWalletClient, parameters: GetQuoteParameters) {
        return getQuote(this.options, walletClient, parameters);
    }

    @Tool({
        name: "sodax_trade",
        description:
            "Execute a cross-network trade through SODAX from the wallet's current network, e.g. USDC on Base to SOL on Solana. Creates a trade intent onchain that a solver fills on the destination network. May send an ERC20 approval first. Needs a wallet that waits for transaction receipts (e.g. the viem wallet). The wallet pays gas on the current network. destinationAddress is required for non-EVM destinations such as Solana and for Hedera, and defaults to the wallet address otherwise. Always get a quote first, show it to the user and ask for confirmation before trading. Settlement is asynchronous: follow it with sodax_get_trade_status.",
    })
    async trade(walletClient: EVMWalletClient, parameters: TradeParameters) {
        return trade(this.options, walletClient, parameters);
    }

    @Tool({
        name: "sodax_get_trade_status",
        description:
            "Check the status of a SODAX trade from the source transaction hash returned by sodax_trade. pending, relaying, relayed, posting_execution and posted_execution mean in progress; failed means it did not complete; solved means: A solver filled the intent; funds on the destination network can take a few minutes to arrive.",
    })
    async getTradeStatus(walletClient: EVMWalletClient, parameters: GetTradeStatusParameters) {
        return getTradeStatus(this.options, walletClient, parameters);
    }
}
