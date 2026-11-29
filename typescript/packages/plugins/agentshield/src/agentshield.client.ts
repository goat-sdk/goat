import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";

export const AGENTSHIELD_BASE_URL = "https://agentshield.live";
const BASE_MAINNET = "eip155:8453";

/** Minimal wallet surface needed to sign an x402 exact payment. */
export type AgentshieldSigner = {
    getAddress(): string;
    signTypedData(data: never): Promise<{ signature: string }>;
};

export type AgentshieldResult =
    | { success: true; route: string; data: unknown }
    | { success: false; charged: false; retryable: boolean; error: "not_found"; data: unknown };

export function toBody(args: object): Record<string, unknown> {
    return Object.fromEntries(Object.entries(args).filter(([_, v]) => v !== undefined && v !== null && v !== ""));
}

export function createAgentshieldClient(wallet: AgentshieldSigner, maxPaymentUsdc: number) {
    if (!Number.isFinite(maxPaymentUsdc) || maxPaymentUsdc < 0) {
        throw new Error(`Invalid maxPaymentUsdc "${maxPaymentUsdc}"`);
    }
    const client = new x402Client();
    client.setSpendControls({ maxAmountPerPayment: maxPaymentUsdc });
    client.registerPolicy((_version, requirements) => requirements.filter((r) => r.network === BASE_MAINNET));
    registerExactEvmScheme(client, {
        signer: {
            address: wallet.getAddress() as `0x${string}`,
            signTypedData: async (message) => {
                const { signature } = await wallet.signTypedData(message as never);
                return signature as `0x${string}`;
            },
        },
    });
    return client;
}

/**
 * POSTs a JSON body to an agentshield.live route and pays the x402 challenge, capped per payment.
 */
export async function callAgentshield(
    wallet: AgentshieldSigner,
    path: string,
    body: Record<string, unknown>,
    options: { maxPaymentUsdc: number; agentRef: string },
): Promise<AgentshieldResult> {
    const fetchWithPayment = wrapFetchWithPayment(
        (input, init) => fetch(input, { ...init, redirect: "manual" }),
        createAgentshieldClient(wallet, options.maxPaymentUsdc),
    );
    const response = await fetchWithPayment(`${AGENTSHIELD_BASE_URL}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-agent-ref": options.agentRef },
        body: JSON.stringify(body),
    });
    const text = await response.text();
    let data: unknown = text;
    try {
        data = JSON.parse(text);
    } catch {
        // keep raw text
    }
    if (response.status === 404) {
        return {
            success: false,
            charged: false,
            retryable: response.headers.get("x-agentshield-retryable") !== "false",
            error: "not_found",
            data,
        };
    }
    if (!response.ok) {
        throw new Error(`agentshield.live${path} returned HTTP ${response.status}: ${text}`);
    }
    return { success: true, route: path, data };
}
