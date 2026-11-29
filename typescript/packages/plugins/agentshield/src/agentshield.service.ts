import { Tool } from "@goat-sdk/core";
import { EVMWalletClient } from "@goat-sdk/wallet-evm";
import { type AgentshieldSigner, callAgentshield, toBody } from "./agentshield.client";
import { InvoiceCheckParameters, PayeeCheckParameters, TransferCheckParameters } from "./parameters";

export type AgentshieldOptions = {
    /** Hard cap per payment in USDC. Default 0.05. */
    maxPaymentUsdc?: number;
    /** Value of the x-agent-ref request header. Default "goat". */
    agentRef?: string;
};

export class AgentshieldService {
    private readonly maxPaymentUsdc: number;
    private readonly agentRef: string;

    constructor(options: AgentshieldOptions = {}) {
        this.maxPaymentUsdc = options.maxPaymentUsdc ?? 0.05;
        this.agentRef = options.agentRef ?? "goat";
    }

    @Tool({
        name: "agentshield_payee_check",
        description:
            "Check a company payee before an invoice or transfer to it is paid. Costs 0.05 USDC on Base via x402. Looks the company up in the official register (country + number), EU VIES (vatid) or GLEIF (lei), compares the legal name with the given name and checks the IBAN format. Send at least one of country+number, vatid or lei. Returns decision (proceed or review), failed, legal_name and name_match. Not a sanctions screen and does not prove who holds the bank account.",
    })
    async payeeCheck(walletClient: EVMWalletClient, parameters: PayeeCheckParameters) {
        if (!(parameters.country && parameters.number) && !parameters.vatid && !parameters.lei) {
            throw new Error("Provide country and number, vatid, or lei.");
        }
        return this.callRoute(walletClient, "/payee", toBody(parameters));
    }

    @Tool({
        name: "agentshield_transfer_check",
        description:
            "Check bank transfer fields before money moves. Costs 0.02 USDC on Base via x402. Validates the IBAN checksum and national format, the BIC, the amount and the currency. Returns ok and the failed fields. Does not confirm the account holder.",
    })
    async transferCheck(walletClient: EVMWalletClient, parameters: TransferCheckParameters) {
        return this.callRoute(walletClient, "/transfer", toBody(parameters));
    }

    @Tool({
        name: "agentshield_invoice_check",
        description:
            "Check invoice amounts before an invoice is paid or sent. Costs 0.03 USDC on Base via x402. Validates that net, VAT and gross agree and that the VAT rate matches the country standard rate. Returns ok and the failed fields.",
    })
    async invoiceCheck(walletClient: EVMWalletClient, parameters: InvoiceCheckParameters) {
        return this.callRoute(walletClient, "/invoice", toBody(parameters));
    }

    private callRoute(walletClient: EVMWalletClient, path: string, body: Record<string, unknown>) {
        return callAgentshield(walletClient as unknown as AgentshieldSigner, path, body, {
            maxPaymentUsdc: this.maxPaymentUsdc,
            agentRef: this.agentRef,
        });
    }
}
