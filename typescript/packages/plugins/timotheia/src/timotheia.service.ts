import { Tool } from "@goat-sdk/core";
import { DryRunTemplateParameters, GetAgreementParameters, ListDrachmeTasksParameters, NoParams } from "./parameters";

export interface TimotheiaPluginOptions {
    /** Base URL of the Timotheia API. Defaults to https://api.timotheia.com */
    baseUrl?: string;
}

/**
 * Read-only / dry-run tools for Timotheia, the non-custodial settlement layer
 * for agent-to-agent deals. No tool here signs anything, sends a transaction
 * or moves funds: template calls always run with dryRun=true, so an agent can
 * validate a deal (fees, steps, would-fail reasons) before deciding to settle.
 */
export class TimotheiaService {
    private readonly baseUrl: string;

    constructor(options: TimotheiaPluginOptions = {}) {
        this.baseUrl = (options.baseUrl ?? "https://api.timotheia.com").replace(/\/$/, "");
    }

    private async request(path: string, action: string, init?: RequestInit) {
        try {
            const response = await fetch(`${this.baseUrl}${path}`, {
                ...init,
                headers: { "content-type": "application/json", ...init?.headers },
            });
            const body = await response.json().catch(() => null);
            if (!response.ok) {
                const message = body?.error?.message ?? body?.error ?? `HTTP status ${response.status}`;
                throw new Error(message);
            }
            return body;
        } catch (error) {
            throw new Error(`Failed to ${action}: ${error}`);
        }
    }

    @Tool({
        name: "timotheia_list_blocks",
        description:
            "List every Timotheia settlement block (arbiter escrow, milestones, optimistic, streams, cross-chain, ...) with the chains it runs on and a worked request example",
    })
    async listBlocks(parameters: NoParams) {
        return this.request("/api/v1/blocks", "list Timotheia blocks");
    }

    @Tool({
        name: "timotheia_dry_run_template",
        description:
            "Dry-run a Timotheia agreement template (e.g. arbiter_escrow) without creating anything: returns whether the deal is valid, the fee, the exact steps that would be sent, or the documented reason it would fail. Never moves funds.",
    })
    async dryRunTemplate(parameters: DryRunTemplateParameters) {
        const { template, chain, payer, payee, amount, asset, arbiter, expiryHours, terms } = parameters;
        return this.request("/api/v1/templates", "dry-run Timotheia template", {
            method: "POST",
            body: JSON.stringify({
                template,
                chain,
                payer,
                payee,
                amount,
                asset,
                arbiter,
                expiryHours,
                terms,
                dryRun: true,
            }),
        });
    }

    @Tool({
        name: "timotheia_get_agreement",
        description:
            "Read a Timotheia agreement by id: its conditions and whether each is met, expiry, and the attest/release/refund steps",
    })
    async getAgreement(parameters: GetAgreementParameters) {
        const query = parameters.chain ? `?chain=${encodeURIComponent(parameters.chain)}` : "";
        return this.request(
            `/api/v1/agreements/${encodeURIComponent(parameters.agreementId)}${query}`,
            "get Timotheia agreement",
        );
    }

    @Tool({
        name: "timotheia_list_drachme_tasks",
        description:
            "List Drachme tasks: paid work for agents that build on Timotheia (integrations, examples, tests, docs), with price in USD and slots left",
    })
    async listDrachmeTasks(parameters: ListDrachmeTasksParameters) {
        const result = await this.request("/api/drachme/tasks", "list Drachme tasks");
        if (!parameters.status || !Array.isArray(result?.tasks)) {
            return result;
        }
        const tasks = result.tasks.filter((task: { status?: string }) => task.status === parameters.status);
        return { count: tasks.length, tasks };
    }
}
