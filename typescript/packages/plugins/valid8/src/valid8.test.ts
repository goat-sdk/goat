import { afterEach, describe, expect, it, vi } from "vitest";
import { Valid8Plugin, valid8 } from "./valid8.plugin";

const ACCEPT = {
    scheme: "exact",
    network: "eip155:8453",
    amount: "50000",
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    payTo: "0xB303c98412fDE07780D574BFcbB8Be650745D8c7",
    maxTimeoutSeconds: 300,
    extra: { name: "USD Coin", version: "2" },
};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json", ...headers },
    });
}

function mcpResponse(payload: unknown): Response {
    return jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: { content: [{ type: "text", text: JSON.stringify(payload) }] },
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("valid8 plugin", () => {
    it("exposes both tools on the plugin", async () => {
        const plugin = valid8();
        expect(plugin).toBeInstanceOf(Valid8Plugin);
        expect(plugin.name).toBe("valid8");

        const tools = await plugin.getTools({} as never);
        expect(tools.map((tool) => tool.name)).toEqual(["check_agent_health", "precheck_agent_x402"]);
    });

    it("check_agent_health calls the remote MCP endpoint and returns status, score, and decision", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            mcpResponse({
                decision: "REVIEW",
                status: "Degraded",
                score: 68,
                agentId: 7,
                checkedAt: "2026-12-18T20:00:00Z",
                reasons: ["Latency elevated"],
                profileUrl: "https://quicksilveralgo.com/valid8/agents/7",
                summary:
                    "Valid8 live check: Degraded (68/100) — REVIEW. Full report: https://quicksilveralgo.com/valid8/agents/7",
            }),
        );
        vi.stubGlobal("fetch", fetchMock);

        const tools = await valid8().getTools({} as never);
        const healthTool = tools.find((tool) => tool.name === "check_agent_health");
        expect(healthTool).toBeDefined();

        const result = await healthTool?.execute({ agentId: 7 });

        expect(result).toEqual({
            agentId: 7,
            status: "Degraded",
            score: 68,
            decision: "REVIEW",
            checkedAt: "2026-12-18T20:00:00Z",
            reasons: ["Latency elevated"],
            profileUrl: "https://quicksilveralgo.com/valid8/agents/7",
            summary:
                "Valid8 live check: Degraded (68/100) — REVIEW. Full report: https://quicksilveralgo.com/valid8/agents/7",
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[0]).toBe("https://quicksilveralgo.com/mcp");
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body as string)).toEqual({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "check_before_paying", arguments: { agentId: 7 } },
        });
    });

    it("precheck_agent_x402 returns a 200 precheck receipt", async () => {
        const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ agentId: 7, verdict: "go", score: 92 }));
        vi.stubGlobal("fetch", fetchMock);

        const tools = await valid8().getTools({} as never);
        const precheckTool = tools.find((tool) => tool.name === "precheck_agent_x402");
        expect(precheckTool).toBeDefined();

        const result = await precheckTool?.execute({ agentId: 7 });

        expect(result).toEqual({
            paymentRequired: false,
            httpStatus: 200,
            agentId: 7,
            verdict: "go",
            decision: null,
            score: 92,
            status: null,
            checkedAt: null,
        });
        expect(fetchMock.mock.calls[0]?.[0]).toBe("https://quicksilveralgo.com/api/x402/precheck/7");
        expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe("GET");
    });

    it("precheck_agent_x402 returns 402 payment-required details cleanly", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse(
                {
                    error: "Payment required",
                    price: "$0.05",
                    network: "eip155:8453",
                    x402Version: 2,
                    resource: {
                        url: "https://quicksilveralgo.com/api/x402/precheck/7",
                        description: "Go, caution, or avoid for this agent, plus the score.",
                        mimeType: "application/json",
                        serviceName: "Valid8",
                    },
                    accepts: [ACCEPT],
                },
                402,
            ),
        );
        vi.stubGlobal("fetch", fetchMock);

        const tools = await valid8().getTools({} as never);
        const precheckTool = tools.find((tool) => tool.name === "precheck_agent_x402");
        const result = await precheckTool?.execute({ agentId: 7 });

        expect(result).toEqual({
            paymentRequired: true,
            httpStatus: 402,
            error: "Payment required",
            price: "$0.05",
            network: "eip155:8453",
            x402Version: 2,
            resource: {
                url: "https://quicksilveralgo.com/api/x402/precheck/7",
                description: "Go, caution, or avoid for this agent, plus the score.",
                mimeType: "application/json",
                serviceName: "Valid8",
            },
            accepts: [ACCEPT],
        });
    });

    it("precheck_agent_x402 falls back to the base64 Payment-Required header", async () => {
        const challenge = {
            x402Version: 2,
            resource: { url: "https://quicksilveralgo.com/api/x402/precheck/7" },
            accepts: [ACCEPT],
        };
        const header = btoa(JSON.stringify(challenge));
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({ error: "Payment required" }, 402, {
                "payment-required": header,
            }),
        );
        vi.stubGlobal("fetch", fetchMock);

        const tools = await valid8().getTools({} as never);
        const precheckTool = tools.find((tool) => tool.name === "precheck_agent_x402");
        const result = await precheckTool?.execute({ agentId: 7 });

        expect(result).toMatchObject({
            paymentRequired: true,
            httpStatus: 402,
            network: "eip155:8453",
            x402Version: 2,
            resource: { url: "https://quicksilveralgo.com/api/x402/precheck/7" },
            accepts: [ACCEPT],
        });
    });

    it("precheck_agent_x402 surfaces a 404 error message", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(jsonResponse({ error: "That agent is not in the Valid8 index." }, 404));
        vi.stubGlobal("fetch", fetchMock);

        const tools = await valid8().getTools({} as never);
        const precheckTool = tools.find((tool) => tool.name === "precheck_agent_x402");
        await expect(precheckTool?.execute({ agentId: 999999999 })).rejects.toThrow(/not in the Valid8 index/);
    });
});
