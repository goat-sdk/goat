import { randomUUID } from "node:crypto";
import { type PredictAsiaXApi, asList, unwrap } from "./api";
import type {
    CancelOrderParameters,
    EmptyParameters,
    ListEventsParameters,
    MarketIdParameters,
    PlaceLimitOrderParameters,
    PriceHistoryParameters,
    SearchMarketsParameters,
} from "./parameters";

function summarizeMarket(market: Record<string, unknown>) {
    const prices = (market.prices ?? {}) as Record<string, unknown>;
    const closes = market.closes_at_ms;
    return {
        id: market.id,
        title: market.title,
        category: market.category,
        status: market.status,
        yesPrice: prices.yes ?? market.yes_price ?? null,
        noPrice: prices.no ?? null,
        volumeUsdt: market.volume_usd ?? null,
        openInterestUsdt: market.open_interest_usd ?? null,
        closesAt: typeof closes === "number" ? new Date(closes).toISOString() : null,
    };
}

function levels(value: unknown) {
    return asList(value)
        .filter((level) => level.price !== undefined && level.size !== undefined)
        .map((level) => ({ price: Number(level.price), size: Number(level.size) }));
}

function checkTick(price: number) {
    const inner = price >= 0.04 && price <= 0.96;
    const tick = inner ? 0.01 : 0.001;
    const steps = price / tick;
    if (Math.abs(steps - Math.round(steps)) > 1e-9) {
        throw new Error(
            `price ${price} is off the tick grid (${tick} steps ${inner ? "between 0.04 and 0.96" : "below 0.04 and above 0.96"})`,
        );
    }
}

export async function searchMarkets(api: PredictAsiaXApi, parameters: SearchMarketsParameters) {
    const body = await api.request("GET", "/markets", {
        q: parameters.query,
        category: parameters.category,
        limit: parameters.limit ?? 10,
    });
    return asList(unwrap(body).markets).map(summarizeMarket);
}

export async function listEvents(api: PredictAsiaXApi, parameters: ListEventsParameters) {
    const body = await api.request("GET", "/events", { limit: parameters.limit ?? 10 });
    return asList(unwrap(body).events).map((event) => ({
        id: event.id,
        title: event.title,
        category: event.category,
        status: event.status,
        totalVolume: event.total_volume,
        markets: asList(event.markets ?? event.top_markets).map((market) => ({
            id: market.id,
            title: market.title,
            yesPrice: market.yes_price,
        })),
    }));
}

export async function getMarket(api: PredictAsiaXApi, parameters: MarketIdParameters) {
    const body = await api.request("GET", `/markets/${encodeURIComponent(parameters.marketId)}`);
    const market = unwrap(body).market as Record<string, unknown> | undefined;
    if (!market) {
        throw new Error(`Market ${parameters.marketId} was not found`);
    }
    return { ...summarizeMarket(market), question: market.question };
}

export async function getOrderBook(api: PredictAsiaXApi, parameters: MarketIdParameters) {
    const body = await api.request("GET", `/markets/${encodeURIComponent(parameters.marketId)}/orderbook`);
    const book = unwrap(body);
    const bids = levels(book.bids);
    const asks = levels(book.asks);
    const mirror = (side: { price: number; size: number }[]) =>
        side.map((level) => ({ price: Math.round((1 - level.price) * 10000) / 10000, size: level.size }));
    return {
        marketId: parameters.marketId,
        mid: book.mid ?? null,
        yes: { bids, asks },
        no: { bids: mirror(asks), asks: mirror(bids) },
    };
}

export async function getPriceHistory(api: PredictAsiaXApi, parameters: PriceHistoryParameters) {
    const range = parameters.range ?? "1d";
    const body = await api.request("GET", `/markets/${encodeURIComponent(parameters.marketId)}/price-history`, {
        range,
    });
    const raw = Array.isArray(body) ? body : asList(unwrap(body).points);
    const points = (raw as { probability: number; time: number }[])
        .filter((point) => Number.isFinite(point.probability) && Number.isFinite(point.time))
        .sort((a, b) => a.time - b.time);
    if (points.length === 0) {
        return { marketId: parameters.marketId, range, points: [] };
    }
    const values = points.map((point) => point.probability);
    const step = Math.max(1, Math.ceil(points.length / 50));
    return {
        marketId: parameters.marketId,
        range,
        first: values[0],
        last: values[values.length - 1],
        high: Math.max(...values),
        low: Math.min(...values),
        points: points.filter((_, i) => i % step === 0 || i === points.length - 1),
    };
}

export async function getBalance(api: PredictAsiaXApi, _parameters: EmptyParameters) {
    const body = await api.request("GET", "/balance", undefined, undefined, true);
    return asList(unwrap(body).balances).map((row) => ({
        asset: row.asset,
        free: row.free,
        reserved: row.reserved,
        total: row.total,
    }));
}

export async function getPositions(api: PredictAsiaXApi, _parameters: EmptyParameters) {
    const body = await api.request("GET", "/positions", undefined, undefined, true);
    return asList(unwrap(body).positions).map((row) => ({
        marketId: row.market_id,
        outcome: row.side,
        shares: row.lots,
        averagePrice: row.avg_price,
        notional: row.notional,
    }));
}

export async function placeLimitOrder(api: PredictAsiaXApi, parameters: PlaceLimitOrderParameters) {
    checkTick(parameters.price);
    const order = {
        market_id: parameters.marketId,
        side: parameters.outcome,
        action: parameters.side,
        order_type: parameters.postOnly ? "post_only" : "limit",
        size: String(parameters.size),
        price: String(parameters.price),
        client_order_id: `goat-${randomUUID()}`,
    };
    const data = unwrap(await api.request("POST", "/orders", undefined, order, true));
    return {
        orderId: data.order_id ?? data.id ?? null,
        status: data.status ?? null,
        restingSize: data.resting_size ?? null,
        rejectReason: data.reject_reason ?? null,
        clientOrderId: order.client_order_id,
        fills: [...asList(data.fills), ...asList(data.mint_fills)].map((fill) => ({
            size: fill.size,
            price: fill.price,
        })),
    };
}

export async function cancelOrder(api: PredictAsiaXApi, parameters: CancelOrderParameters) {
    const data = unwrap(
        await api.request("DELETE", `/orders/${encodeURIComponent(parameters.orderId)}`, undefined, undefined, true),
    );
    return {
        orderId: parameters.orderId,
        cancelled: data.cancelled === true,
        status: data.current_status ?? null,
    };
}
