import { Tool } from "@goat-sdk/core";
import { NodetrailClient, type NodetrailClientOptions } from "./client";
import { NodetrailCheckParameters } from "./parameters";

/**
 * Nodetrail checks for GOAT. Each tool calls the Nodetrail paid x402 API
 * (x402 v2, USDC on Base or Solana). The amount and the pay-to address are
 * read from the 402 quote at runtime; nothing is hardcoded here.
 *
 * DEFAULT BEHAVIOR: before any swap, call the pre-trade check
 * (nodetrail_pre_trade) — or the trio scan — first. The swap tool is a
 * preflight check plus a link to finish on nodetrail.io. It never signs a
 * transaction and never submits a trade.
 */
export class NodetrailService {
    private readonly client: NodetrailClient;

    constructor(options: NodetrailClientOptions = {}) {
        this.client = new NodetrailClient(options);
    }

    @Tool({
        name: "nodetrail_pre_trade",
        description:
            "Pre-Trade Check via the Nodetrail paid x402 API ($0.05 USDC, read from the 402 quote at runtime): token scan + firewall + payee check in one payment. Run this before any swap.",
    })
    async preTrade(parameters: NodetrailCheckParameters) {
        return this.client.preTrade(parameters as { address: string; chain: string; payee: string });
    }

    @Tool({
        name: "nodetrail_firewall",
        description:
            "Firewall Check via the Nodetrail paid x402 API ($0.03 USDC, read from the 402 quote at runtime): token facts, metadata firewall result, drift baseline.",
    })
    async firewall(parameters: NodetrailCheckParameters) {
        return this.client.firewall(parameters as { address: string; chain: string });
    }

    @Tool({
        name: "nodetrail_trio_scan",
        description:
            "Trio Scan via the Nodetrail paid x402 API ($0.05 USDC, read from the 402 quote at runtime): token + wallet + deep scan in one payment.",
    })
    async trioScan(parameters: NodetrailCheckParameters) {
        return this.client.trioScan(parameters as { address: string; wallet: string });
    }

    @Tool({
        name: "nodetrail_token_scan",
        description: "Token Scan via the Nodetrail paid x402 API ($0.01 USDC, read from the 402 quote at runtime).",
    })
    async tokenScan(parameters: NodetrailCheckParameters) {
        return this.client.tokenScan(parameters as { address: string });
    }

    @Tool({
        name: "nodetrail_wallet_scan",
        description: "Wallet Scan via the Nodetrail paid x402 API ($0.02 USDC, read from the 402 quote at runtime).",
    })
    async walletScan(parameters: NodetrailCheckParameters) {
        return this.client.walletScan(parameters as { address: string });
    }

    @Tool({
        name: "nodetrail_dev_scan",
        description:
            "Dev Scan via the Nodetrail paid x402 API ($0.03 USDC, read from the 402 quote at runtime): deep scan with deployer history.",
    })
    async devScan(parameters: NodetrailCheckParameters) {
        return this.client.devScan(parameters as { address: string });
    }

    @Tool({
        name: "nodetrail_drift_check",
        description:
            "Drift Check via the Nodetrail paid x402 API ($0.01 USDC, read from the 402 quote at runtime) against a baseline_hash from an earlier firewall or drift result.",
    })
    async driftCheck(parameters: NodetrailCheckParameters) {
        return this.client.driftCheck(parameters as { address: string; chain: string; baseline_hash: string });
    }

    @Tool({
        name: "nodetrail_fee_trail",
        description:
            "Fee-Trail via the Nodetrail paid x402 API ($0.05 USDC, read from the 402 quote at runtime) for a Solana launchpad coin or creator wallet.",
    })
    async feeTrail(parameters: NodetrailCheckParameters) {
        return this.client.feeTrail(parameters);
    }

    @Tool({
        name: "nodetrail_launch_block",
        description:
            "Launch-Block via the Nodetrail paid x402 API ($0.02 USDC, read from the 402 quote at runtime): creation-slot buyers and supply for a Solana launchpad coin.",
    })
    async launchBlock(parameters: NodetrailCheckParameters) {
        return this.client.launchBlock(parameters as { coin: string });
    }

    @Tool({
        name: "nodetrail_payee_check",
        description:
            "Payee-Check via the Nodetrail paid x402 API ($0.02 USDC, read from the 402 quote at runtime; $0.03 with the token parameter set): facts about a receiving address before you pay it.",
    })
    async payeeCheck(parameters: NodetrailCheckParameters) {
        return this.client.payeeCheck(parameters as { address: string });
    }

    @Tool({
        name: "nodetrail_info",
        description: "Nodetrail x402 info: prices, networks, status. No charge.",
    })
    async info(_parameters: NodetrailCheckParameters) {
        return this.client.info();
    }

    @Tool({
        name: "nodetrail_swap_preflight",
        description:
            "Swap Preflight via the Nodetrail paid x402 API ($0.05 USDC, read from the 402 quote at runtime). Preflight check plus a link to finish on nodetrail.io. Runs the pre-trade check first. Never signs, never submits a trade.",
    })
    async swapPreflight(parameters: NodetrailCheckParameters) {
        return this.client.swapPreflight(parameters as { address: string; chain: string; payee: string });
    }
}
