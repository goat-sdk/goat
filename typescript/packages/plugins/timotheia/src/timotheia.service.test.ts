import { afterEach, describe, expect, it, vi } from "vitest";
import { TimotheiaService } from "./timotheia.service";

describe("TimotheiaService", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("lists settlement blocks for a chain", async () => {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ chain: "base", templates: [{ name: "arbiter_escrow" }] }),
        }));
        vi.stubGlobal("fetch", fetchMock);

        const service = new TimotheiaService();
        const result = await service.listSettlementBlocks({ chain: "base" } as never);

        expect(fetchMock).toHaveBeenCalledWith("https://api.timotheia.com/api/v1/templates?chain=base");
        expect(result.templates[0].name).toBe("arbiter_escrow");
    });

    it("fetches agent reputation by wallet", async () => {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ wallet: "0xabc", trust: "new" }),
        }));
        vi.stubGlobal("fetch", fetchMock);

        const service = new TimotheiaService();
        await service.getAgentReputation({ wallet: "0xabc" } as never);

        expect(fetchMock).toHaveBeenCalledWith("https://api.timotheia.com/api/v1/agents/0xabc");
    });

    it("throws on HTTP errors", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })),
        );

        const service = new TimotheiaService();
        await expect(service.getRecipe({ id: "nope" } as never)).rejects.toThrow("HTTP status 404");
    });
});
