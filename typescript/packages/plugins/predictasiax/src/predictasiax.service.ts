import { Tool } from "@goat-sdk/core";
import * as actions from "./actions";
import { PredictAsiaXApi, type PredictAsiaXOptions } from "./api";
import {
    CancelOrderParameters,
    EmptyParameters,
    ListEventsParameters,
    MarketIdParameters,
    PlaceLimitOrderParameters,
    PriceHistoryParameters,
    SearchMarketsParameters,
} from "./parameters";

export class PredictAsiaXService {
    private readonly api: PredictAsiaXApi;

    constructor(options: PredictAsiaXOptions = {}) {
        this.api = new PredictAsiaXApi(options);
    }

    @Tool({
        name: "predictasiax_search_markets",
        description:
            "Search PredictAsiaX prediction markets (YES/NO questions settled in USDT) by title words and/or category. Returns each market's id, title, category, status, YES and NO prices (the implied probability), volume and open interest in USDT and close time.",
    })
    async searchMarkets(parameters: SearchMarketsParameters) {
        return actions.searchMarkets(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_list_events",
        description:
            "List PredictAsiaX events. An event groups related markets, e.g. one market per candidate of an election. Returns each event's id, title, category, total volume and its leading markets with YES prices.",
    })
    async listEvents(parameters: ListEventsParameters) {
        return actions.listEvents(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_get_market",
        description:
            "Get one PredictAsiaX market by id: question, category, status, YES and NO prices, volume, open interest and close time.",
    })
    async getMarket(parameters: MarketIdParameters) {
        return actions.getMarket(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_get_order_book",
        description:
            "Get the order book of a PredictAsiaX market: the YES book and the NO book (its mirror: a NO bid at q is a YES ask at 1 - q). Prices are USDT per share, sizes are shares.",
    })
    async getOrderBook(parameters: MarketIdParameters) {
        return actions.getOrderBook(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_get_price_history",
        description:
            "Get the YES probability history of a PredictAsiaX market over 1h, 6h, 1d, 7d, 30d or 90d: first, last, high and low probability and up to 50 points (time in ms).",
    })
    async getPriceHistory(parameters: PriceHistoryParameters) {
        return actions.getPriceHistory(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_get_balance",
        description:
            "Get the free, reserved (in open orders) and total USDT balance of the configured PredictAsiaX account. Needs an API key.",
    })
    async getBalance(_parameters: EmptyParameters) {
        return actions.getBalance(this.api, _parameters);
    }

    @Tool({
        name: "predictasiax_get_positions",
        description:
            "List the open positions of the configured PredictAsiaX account: market id, outcome, shares, average entry price and notional in USDT. Needs an API key.",
    })
    async getPositions(_parameters: EmptyParameters) {
        return actions.getPositions(this.api, _parameters);
    }

    @Tool({
        name: "predictasiax_place_limit_order",
        description:
            "Place a limit order on a PredictAsiaX market with the configured account: buy or sell shares of YES or NO at a price in USDT per share (0.0001-0.9999), optionally post-only. Buying at price p costs size * p USDT; each share pays 1 USDT if that outcome wins. This spends real funds: confirm the order with the user first. Needs an API key.",
    })
    async placeLimitOrder(parameters: PlaceLimitOrderParameters) {
        return actions.placeLimitOrder(this.api, parameters);
    }

    @Tool({
        name: "predictasiax_cancel_order",
        description:
            "Cancel one resting order of the configured PredictAsiaX account by its order id. Needs an API key.",
    })
    async cancelOrder(parameters: CancelOrderParameters) {
        return actions.cancelOrder(this.api, parameters);
    }
}
