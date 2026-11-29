import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AGENTSHIELD_BASE_URL, type AgentshieldSigner, callAgentshield, toBody } from "./agentshield.client";

const mockClient = { setSpendControls: vi.fn(), registerPolicy: vi.fn() };
const mockFetchWithPayment = vi.fn();

vi.mock("@x402/fetch", () => ({
    x402Client: vi.fn(() => mockClient),
    wrapFetchWithPayment: vi.fn(() => mockFetchWithPayment),
}));
vi.mock("@x402/evm/exact/client", () => ({ registerExactEvmScheme: vi.fn() }));

const wallet: AgentshieldSigner = {
    getAddress: () => "0x1234567890abcdef1234567890abcdef12345678",
    signTypedData: vi.fn(async () => ({ signature: "0xabc" })),
};
const options = { maxPaymentUsdc: 0.05, agentRef: "goat" };

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

describe("agentshield client", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("drops empty fields from the body", () => {
        expect(toBody({ iban: "DE89", bic: undefined, name: "" })).toEqual({ iban: "DE89" });
    });

    it("posts the body with the x-agent-ref header", async () => {
        mockFetchWithPayment.mockResolvedValueOnce(jsonResponse(200, { decision: "proceed", failed: [] }));
        const result = await callAgentshield(
            wallet,
            "/payee",
            toBody({ country: "GB", number: "00445790", name: "Tesco PLC", vatid: undefined }),
            options,
        );
        expect(result).toEqual({ success: true, route: "/payee", data: { decision: "proceed", failed: [] } });
        const [url, init] = mockFetchWithPayment.mock.calls[0];
        expect(url).toBe(`${AGENTSHIELD_BASE_URL}/payee`);
        expect(init.method).toBe("POST");
        expect(init.headers["x-agent-ref"]).toBe("goat");
        expect(JSON.parse(init.body)).toEqual({ country: "GB", number: "00445790", name: "Tesco PLC" });
    });

    it("reports the unpaid 404 as not charged", async () => {
        mockFetchWithPayment.mockResolvedValueOnce(
            jsonResponse(404, { known: false }, { "x-agentshield-retryable": "false" }),
        );
        const result = await callAgentshield(wallet, "/transfer", { iban: "XX00" }, options);
        expect(result).toMatchObject({ success: false, charged: false, retryable: false, error: "not_found" });
    });

    it("throws on other HTTP errors", async () => {
        mockFetchWithPayment.mockResolvedValueOnce(jsonResponse(500, { error: "x" }));
        await expect(callAgentshield(wallet, "/invoice", { net: "1", gross: "1" }, options)).rejects.toThrow(
            "HTTP 500",
        );
    });

    it("caps each payment and only pays on Base mainnet", async () => {
        mockFetchWithPayment.mockResolvedValueOnce(jsonResponse(200, { ok: true, failed: [] }));
        await callAgentshield(wallet, "/invoice", { net: "1", gross: "1" }, { maxPaymentUsdc: 0.03, agentRef: "x" });
        expect(x402Client).toHaveBeenCalled();
        expect(wrapFetchWithPayment).toHaveBeenCalled();
        expect(mockClient.setSpendControls).toHaveBeenCalledWith({ maxAmountPerPayment: 0.03 });
        const policy = mockClient.registerPolicy.mock.calls[0][0];
        expect(policy(2, [{ network: "eip155:8453" }, { network: "eip155:84532" }])).toEqual([
            { network: "eip155:8453" },
        ]);
    });

    it("rejects an invalid cap", async () => {
        await expect(callAgentshield(wallet, "/invoice", {}, { maxPaymentUsdc: -1, agentRef: "x" })).rejects.toThrow();
    });

    it("signs through the wallet", async () => {
        mockFetchWithPayment.mockResolvedValueOnce(jsonResponse(200, { ok: true, failed: [] }));
        await callAgentshield(wallet, "/invoice", {}, options);
        const signer = vi.mocked(registerExactEvmScheme).mock.calls[0][1].signer;
        expect(signer.address).toBe(wallet.getAddress());
        await expect(signer.signTypedData({ domain: {}, types: {}, primaryType: "X", message: {} })).resolves.toBe(
            "0xabc",
        );
    });
});
