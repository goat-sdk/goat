import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as actions from "./actions";
import { PredictAsiaXApi, type PredictAsiaXOptions } from "./api";

const client = (options: PredictAsiaXOptions = {}) => new PredictAsiaXApi(options);

function reply(body: unknown, status = 200) {
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) } as Response;
}

describe("PredictAsiaX actions", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("searches markets without a key", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
            reply({
                ok: true,
                data: {
                    markets: [
                        {
                            id: "btc-200000-hit-2026",
                            title: "Will Bitcoin reach $200,000 by end of 2026?",
                            category: "Crypto",
                            status: "open",
                            prices: { yes: 0.0687, no: 0.9313 },
                            volume_usd: "14702.511",
                            open_interest_usd: "2852.73",
                            closes_at_ms: 1798761599000,
                        },
                    ],
                },
            }),
        );
        const markets = await actions.searchMarkets(client(), { query: "bitcoin", limit: 5 });
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("https://api.predictasiax.com/v1/markets?limit=5&q=bitcoin");
        expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
        expect(markets[0]).toMatchObject({
            id: "btc-200000-hit-2026",
            yesPrice: 0.0687,
            closesAt: "2026-12-31T23:59:59.000Z",
        });
    });

    it("mirrors the YES book into the NO book", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            reply({ data: { bids: [{ price: "0.9", size: 83 }], asks: [{ price: "0.94", size: 79 }], mid: "0.92" } }),
        );
        const book = await actions.getOrderBook(client(), { marketId: "m1" });
        expect(book.no).toEqual({ bids: [{ price: 0.06, size: 79 }], asks: [{ price: 0.1, size: 83 }] });
    });

    it("summarizes the price history", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            reply([
                { probability: 0.08, time: 2000 },
                { probability: 0.0687, time: 1000 },
            ]),
        );
        const history = await actions.getPriceHistory(client(), { marketId: "m1", range: "6h" });
        expect(history).toMatchObject({ first: 0.0687, last: 0.08, high: 0.08, low: 0.0687 });
    });

    it("refuses private tools without a key", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch");
        await expect(actions.getBalance(client(), {})).rejects.toThrow("needs a PredictAsiaX API key");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("uses a bearer token without a key id", async () => {
        const fetchMock = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(reply({ data: { balances: [{ asset: "USDT", free: 1, reserved: 0, total: "1" }] } }));
        await actions.getBalance(client({ apiKey: "sk_test_secret" }), {});
        const init = fetchMock.mock.calls[0][1];
        expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_secret");
    });

    it("signs orders with HMAC-SHA256 when a key id is set", async () => {
        const fetchMock = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(reply({ data: { status: "OPEN", order_id: "ord-1", resting_size: 10, fills: [] } }));
        const result = await actions.placeLimitOrder(client({ apiKey: "sk_test_secret", apiKeyId: "api_test" }), {
            marketId: "m1",
            outcome: "no",
            side: "buy",
            size: 10,
            price: 0.97,
        });
        const [url, init] = fetchMock.mock.calls[0];
        const headers = init?.headers as Record<string, string>;
        expect(url).toBe("https://api.predictasiax.com/v1/orders");
        expect(JSON.parse(init?.body as string)).toMatchObject({
            market_id: "m1",
            side: "no",
            action: "buy",
            order_type: "limit",
            size: "10",
            price: "0.97",
        });
        const canonical = [headers["PAX-TIMESTAMP"], headers["PAX-NONCE"], "POST", "/v1/orders", init?.body].join("\n");
        expect(headers["PAX-ADDRESS"]).toBe("api_test");
        expect(headers["PAX-SIGNATURE"]).toBe(
            createHmac("sha256", "sk_test_secret").update(canonical).digest("base64"),
        );
        expect(result).toMatchObject({ orderId: "ord-1", status: "OPEN" });
    });

    it("rejects a price off the tick grid", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch");
        await expect(
            actions.placeLimitOrder(client({ apiKey: "sk_test_secret" }), {
                marketId: "m1",
                outcome: "yes",
                side: "buy",
                size: 1,
                price: 0.555,
            }),
        ).rejects.toThrow("off the tick grid");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("reports API errors with their code", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            reply({ error: { code: "MARKET_NOT_FOUND", message: "market not found" } }, 404),
        );
        await expect(actions.getMarket(client(), { marketId: "nope" })).rejects.toThrow(
            "PredictAsiaX HTTP 404 MARKET_NOT_FOUND: market not found",
        );
    });
});
