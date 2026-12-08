import { Chain, PluginBase, createTool } from "@goat-sdk/core";
import { Transaction } from "@mysten/sui/transactions";
import { z } from "zod";
import { SuiWalletClient } from "./SuiWalletClient";

const SUI_ADDRESS_REGEX = /^0x[0-9a-fA-F]{64}$/;
const MIST_PER_SUI = 1_000_000_000;

export const sendSUIParametersSchema = z.object({
    to: z
        .string()
        .regex(SUI_ADDRESS_REGEX, "Invalid Sui address: expected 0x followed by 64 hex characters. An invalid address means funds are sent nowhere and the transaction fails irreversibly.")
        .describe("The recipient's Sui address (0x + 64 hex characters)"),
    amount: z
        .number()
        .int("Amount must be an integer number of MIST")
        .positive("Amount must be greater than 0")
        .safe()
        .describe("The amount to send in MIST (the smallest SUI unit: 1 SUI = 1,000,000,000 MIST). Do NOT pass amounts in whole SUI unless you multiply by 1e9 first."),
});

const sendSUIMethod = async (walletClient: SuiWalletClient, parameters: z.infer<typeof sendSUIParametersSchema>) => {
    const { to, amount } = parameters;
    const tx = new Transaction();
    const [coin] = tx.splitCoins(tx.gas, [amount]);
    tx.transferObjects([coin], to);
    return walletClient.sendTransaction({
        transaction: tx,
    });
};

export class SendSUIPlugin extends PluginBase<SuiWalletClient> {
    constructor() {
        super("sendSUI", []);
    }

    supportsChain = (chain: Chain) => chain.type === "sui";

    getTools(walletClient: SuiWalletClient) {
        const sendTool = createTool(
            {
                name: "send_sui",
                description: "Send SUI to an address.",
                parameters: sendSUIParametersSchema,
            },
            // Implement the method
            (parameters: z.infer<typeof sendSUIParametersSchema>) => sendSUIMethod(walletClient, parameters),
        );
        return [sendTool];
    }
}
