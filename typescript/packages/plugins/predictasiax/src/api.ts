import { createHmac, randomUUID } from "node:crypto";

export const PREDICTASIAX_API_URL = "https://api.predictasiax.com/v1";

export type PredictAsiaXOptions = {
    /** Secret API key (sk_...). Only needed for the account and order tools. */
    apiKey?: string;
    /** Key id (api_...). When set, private requests are signed with HMAC-SHA256 instead of a bearer token. */
    apiKeyId?: string;
    /** API base URL (default https://api.predictasiax.com/v1). */
    baseUrl?: string;
};

type Query = Record<string, string | number | undefined>;

export class PredictAsiaXApi {
    private readonly baseUrl: string;

    constructor(private readonly options: PredictAsiaXOptions = {}) {
        this.baseUrl = (options.baseUrl ?? PREDICTASIAX_API_URL).replace(/\/+$/, "");
    }

    async request(
        method: "GET" | "POST" | "DELETE",
        path: string,
        query?: Query,
        body?: Record<string, unknown>,
        authenticated = false,
    ): Promise<unknown> {
        const entries = Object.entries(query ?? {})
            .filter(([, value]) => value !== undefined && value !== "")
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        const search = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
        const pathWithQuery = search ? `${path}?${search}` : path;
        const bodyText = body === undefined ? undefined : JSON.stringify(body);
        const headers: Record<string, string> = { Accept: "application/json" };
        if (bodyText !== undefined) {
            headers["Content-Type"] = "application/json";
        }
        if (method !== "GET") {
            headers["Idempotency-Key"] = `goat-${randomUUID()}`;
        }
        if (authenticated) {
            Object.assign(headers, this.authHeaders(method, pathWithQuery, bodyText ?? ""));
        }
        const response = await fetch(`${this.baseUrl}${pathWithQuery}`, { method, headers, body: bodyText });
        const text = await response.text();
        let parsed: unknown;
        try {
            parsed = text ? JSON.parse(text) : {};
        } catch {
            parsed = undefined;
        }
        if (!response.ok) {
            const error = (parsed as { error?: unknown } | undefined)?.error;
            const code = typeof error === "string" ? error : (error as { code?: string } | undefined)?.code;
            const message = (error as { message?: string } | undefined)?.message;
            throw new Error(
                `PredictAsiaX HTTP ${response.status}${code ? ` ${code}` : ""}${message ? `: ${message}` : ""}`,
            );
        }
        if (parsed === undefined) {
            throw new Error("PredictAsiaX returned a response that is not JSON");
        }
        return parsed;
    }

    private authHeaders(method: string, pathWithQuery: string, body: string): Record<string, string> {
        const { apiKey, apiKeyId } = this.options;
        if (!apiKey) {
            throw new Error(
                "This tool needs a PredictAsiaX API key: pass apiKey to predictasiax({ apiKey }). Keys are created in the Builder Portal (Settings > API Keys), see https://docs.predictasiax.com/auth",
            );
        }
        if (!apiKeyId) {
            return { Authorization: `Bearer ${apiKey}` };
        }
        const timestamp = String(Math.floor(Date.now() / 1000));
        const nonce = randomUUID().replace(/-/g, "");
        const canonical = [timestamp, nonce, method, `/v1${pathWithQuery}`, body].join("\n");
        return {
            "PAX-ADDRESS": apiKeyId,
            "PAX-TIMESTAMP": timestamp,
            "PAX-NONCE": nonce,
            "PAX-SIGNATURE": createHmac("sha256", apiKey).update(canonical).digest("base64"),
        };
    }
}

export function unwrap(body: unknown): Record<string, unknown> {
    const record = (body ?? {}) as Record<string, unknown>;
    const data = record.data;
    return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : record;
}

export function asList(value: unknown): Record<string, unknown>[] {
    return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}
