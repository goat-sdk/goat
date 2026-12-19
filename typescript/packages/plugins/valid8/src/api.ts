export const VALID8_BASE_URL = "https://quicksilveralgo.com";

export type Valid8Decision = "NO_KNOWN_ISSUES" | "REVIEW" | "BLOCK" | "UNKNOWN";

export interface AgentHealth {
    agentId: number;
    status: string | null;
    score: number | null;
    decision: Valid8Decision;
    checkedAt: string | null;
    reasons: string[];
    profileUrl: string | null;
    summary: string | null;
}

export interface X402PaymentAccept {
    scheme: string;
    network: string;
    amount: string;
    asset: string;
    payTo: string;
    maxTimeoutSeconds?: number;
    extra?: Record<string, unknown>;
}

export interface X402Resource {
    url?: string;
    description?: string;
    mimeType?: string;
    serviceName?: string;
    tags?: string[];
    iconUrl?: string;
}

export interface PrecheckReceipt {
    paymentRequired: false;
    httpStatus: 200;
    agentId: number;
    verdict: "go" | "caution" | "avoid" | null;
    decision: Valid8Decision | null;
    score: number | null;
    status: string | null;
    checkedAt: string | null;
}

export interface PrecheckPaymentRequired {
    paymentRequired: true;
    httpStatus: 402;
    error: string | null;
    price: string | null;
    network: string | null;
    x402Version: number | null;
    resource: X402Resource | null;
    accepts: X402PaymentAccept[];
}

export type PrecheckResult = PrecheckReceipt | PrecheckPaymentRequired;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
    return typeof value === "string" ? value : null;
}

function normalizeDecision(value: unknown): Valid8Decision {
    return value === "NO_KNOWN_ISSUES" || value === "REVIEW" || value === "BLOCK" || value === "UNKNOWN"
        ? value
        : "UNKNOWN";
}

function asVerdict(value: unknown): PrecheckReceipt["verdict"] {
    return value === "go" || value === "caution" || value === "avoid" ? value : null;
}

function toPaymentAccept(value: unknown): X402PaymentAccept | null {
    if (!isRecord(value)) return null;
    const scheme = stringOrNull(value.scheme);
    const network = stringOrNull(value.network);
    const amount = stringOrNull(value.amount);
    const asset = stringOrNull(value.asset);
    const payTo = stringOrNull(value.payTo);
    if (!scheme || !network || !amount || !asset || !payTo) return null;
    const accept: X402PaymentAccept = { scheme, network, amount, asset, payTo };
    if (typeof value.maxTimeoutSeconds === "number") accept.maxTimeoutSeconds = value.maxTimeoutSeconds;
    if (isRecord(value.extra)) accept.extra = value.extra;
    return accept;
}

function toResource(value: unknown): X402Resource | null {
    if (!isRecord(value)) return null;
    const resource: X402Resource = {};
    const url = stringOrNull(value.url);
    const description = stringOrNull(value.description);
    const mimeType = stringOrNull(value.mimeType);
    const serviceName = stringOrNull(value.serviceName);
    const iconUrl = stringOrNull(value.iconUrl);
    if (url) resource.url = url;
    if (description) resource.description = description;
    if (mimeType) resource.mimeType = mimeType;
    if (serviceName) resource.serviceName = serviceName;
    if (iconUrl) resource.iconUrl = iconUrl;
    if (Array.isArray(value.tags)) {
        resource.tags = value.tags.filter((tag): tag is string => typeof tag === "string");
    }
    return Object.keys(resource).length > 0 ? resource : null;
}

function decodeBase64Json(value: string | null): Record<string, unknown> | null {
    if (!value) return null;
    try {
        const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
        const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
        const decoded = atob(padded);
        const bytes = Uint8Array.from(decoded, (char) => char.charCodeAt(0));
        const parsed = JSON.parse(new TextDecoder().decode(bytes));
        return isRecord(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function parseMcpMessage(raw: string): Record<string, unknown> {
    const trimmed = raw.trim();
    if (!trimmed) {
        throw new Error("Valid8 MCP endpoint returned an empty response.");
    }
    const candidates = [trimmed];
    for (const line of trimmed.split(/\r?\n/)) {
        if (line.startsWith("data:")) {
            const data = line.slice(5).trim();
            if (data) candidates.push(data);
        }
    }
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            if (isRecord(parsed)) return parsed;
        } catch {
            // Try the next candidate (for example the data lines of an SSE response).
        }
    }
    throw new Error("Valid8 MCP endpoint returned an invalid JSON-RPC response.");
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
    const text = await response.text();
    if (!text.trim()) return null;
    try {
        const parsed = JSON.parse(text);
        return isRecord(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

export class Valid8Api {
    constructor(
        private readonly baseUrl: string = VALID8_BASE_URL,
        private readonly fetchImpl?: typeof fetch,
    ) {}

    async getAgentHealth(agentId: number): Promise<AgentHealth> {
        const payload = await this.callMcpTool("check_before_paying", { agentId });
        const result = isRecord(payload) ? payload : {};
        return {
            agentId: typeof result.agentId === "number" ? result.agentId : agentId,
            status: stringOrNull(result.status),
            score: typeof result.score === "number" ? result.score : null,
            decision: normalizeDecision(result.decision),
            checkedAt: stringOrNull(result.checkedAt),
            reasons: Array.isArray(result.reasons)
                ? result.reasons.filter((reason): reason is string => typeof reason === "string")
                : [],
            profileUrl: stringOrNull(result.profileUrl),
            summary: stringOrNull(result.summary),
        };
    }

    async precheckAgent(agentId: number): Promise<PrecheckResult> {
        const response = await this.request(`${this.endpoint(`/api/x402/precheck/${agentId}`)}`, {
            method: "GET",
            headers: { accept: "application/json" },
        });
        const body = await readJson(response);
        if (response.status === 402) {
            return this.parsePaymentRequired(response, body);
        }
        if (!response.ok) {
            const message = body && typeof body.error === "string" ? body.error : response.statusText;
            throw new Error(`Valid8 precheck request failed (${response.status}): ${message || "Unknown error"}`);
        }
        return {
            paymentRequired: false,
            httpStatus: 200,
            agentId: body && typeof body.agentId === "number" ? body.agentId : agentId,
            verdict: asVerdict(body?.verdict),
            decision: body?.decision == null ? null : normalizeDecision(body.decision),
            score: body && typeof body.score === "number" ? body.score : null,
            status: stringOrNull(body?.status),
            checkedAt: stringOrNull(body?.checkedAt),
        };
    }

    private parsePaymentRequired(response: Response, body: Record<string, unknown> | null): PrecheckPaymentRequired {
        const header = response.headers.get("payment-required") ?? response.headers.get("x-payment-required");
        const decoded = decodeBase64Json(header);
        const merged: Record<string, unknown> = { ...(decoded ?? {}), ...(body ?? {}) };
        if (!Array.isArray(merged.accepts) && decoded && Array.isArray(decoded.accepts)) {
            merged.accepts = decoded.accepts;
        }
        const accepts = Array.isArray(merged.accepts)
            ? merged.accepts.map(toPaymentAccept).filter((item): item is X402PaymentAccept => item !== null)
            : [];
        return {
            paymentRequired: true,
            httpStatus: 402,
            error: stringOrNull(merged.error) ?? "Payment required",
            price: stringOrNull(merged.price),
            network: stringOrNull(merged.network) ?? accepts[0]?.network ?? null,
            x402Version: typeof merged.x402Version === "number" ? merged.x402Version : null,
            resource: toResource(merged.resource),
            accepts,
        };
    }

    private async callMcpTool(name: string, args: Record<string, unknown>): Promise<unknown> {
        const response = await this.request(this.endpoint("/mcp"), {
            method: "POST",
            headers: {
                "content-type": "application/json",
                accept: "application/json, text/event-stream",
            },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: 1,
                method: "tools/call",
                params: { name, arguments: args },
            }),
        });
        if (!response.ok) {
            throw new Error(`Valid8 MCP request failed with HTTP ${response.status}`);
        }
        const message = parseMcpMessage(await response.text());
        if (isRecord(message.error)) {
            const errorMessage = stringOrNull(message.error.message) ?? "Unknown JSON-RPC error";
            throw new Error(`Valid8 MCP request failed: ${errorMessage}`);
        }
        const result = isRecord(message.result) ? message.result : {};
        if (result.isError === true) {
            throw new Error(`Valid8 MCP tool ${name} returned an error.`);
        }
        const content = Array.isArray(result.content) ? result.content : [];
        const text = content
            .map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : null))
            .find((item): item is string => item !== null);
        if (!text) {
            throw new Error(`Valid8 MCP tool ${name} returned no text content.`);
        }
        let payload: unknown;
        try {
            payload = JSON.parse(text);
        } catch {
            throw new Error(`Valid8 MCP tool ${name} returned invalid JSON.`);
        }
        if (isRecord(payload) && typeof payload.error === "string") {
            throw new Error(`Valid8 MCP tool ${name} failed: ${payload.error}`);
        }
        return payload;
    }

    private endpoint(path: string): string {
        return `${this.baseUrl.replace(/\/+$/, "")}${path}`;
    }

    private async request(url: string, init: RequestInit): Promise<Response> {
        const fetchImpl = this.fetchImpl ?? fetch;
        return fetchImpl(url, init);
    }
}
