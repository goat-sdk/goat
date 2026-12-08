import { Chain, PluginBase, createTool } from "@goat-sdk/core";
import { Transaction } from "@mysten/sui/transactions";
import { z } from "zod";
import { SuiWalletClient } from "./SuiWalletClient";

const SUI_ADDRESS_REGEX = /^0x[a-fA-F0-9]{64}$/;

const sendSUIParametersSchema = z.object({
    to: z
        .string()
        .regex(SUI_ADDRESS_REGEX, "Invalid SUI address: must be a 32-byte hex string prefixed with 0x")
        .describe("The recipient's address"),
    amount: z
        .number()
        .positive("Amount must be a positive number")
        .max(Number.MAX_SAFE_INTEGER, "Amount exceeds maximum safe value")
        .describe("The amount of SUI to send"),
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
