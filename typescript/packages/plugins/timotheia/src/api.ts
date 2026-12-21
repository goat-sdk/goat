export class TimotheiaAPI {
    private readonly baseUrl: string;

    constructor(baseUrl = "https://api.timotheia.com") {
        this.baseUrl = baseUrl.replace(/\/$/, "");
    }

    async get(path: string, query: Record<string, string | undefined> = {}): Promise<unknown> {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(query)) {
            if (value !== undefined) {
                params.set(key, value);
            }
        }
        const qs = params.toString();
        const response = await fetch(`${this.baseUrl}${path}${qs ? `?${qs}` : ""}`, {
            headers: { accept: "application/json" },
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(`Timotheia API ${path} answered HTTP ${response.status}: ${JSON.stringify(body)}`);
        }
        return body;
    }
}
