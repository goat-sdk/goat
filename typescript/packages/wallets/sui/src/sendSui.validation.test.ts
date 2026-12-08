import { describe, expect, it } from "vitest";
import { sendSUIParametersSchema } from "./sendSui.plugin";

// Mutation check: if input validation is removed from sendSUIParametersSchema, these tests MUST fail.
describe("sendSUI input validation (LLM-facing guard)", () => {
    const addr = "0x" + "5d1b2c0a1f8e3d7c6b5a493827160f1e2d3c4b5a6f7e8d9c0b1a2f3e4d5c6b7a";

    it("rejects addresses missing 0x prefix (LLM hallucination guard: irreversible transfer to nowhere)", () => {
        expect(
            sendSUIParametersSchema.safeParse({ to: "5d1b2c0a1f8e3d7c6b5a493827160f1e2d3c4b5a6f7e8d9c0b1a2f3e4d5c6b7a", amount: 1_000_000_000 }).success,
        ).toBe(false);
    });
    it("rejects short or non-hex addresses", () => {
        expect(sendSUIParametersSchema.safeParse({ to: "0xdead", amount: 1_000_000_000 }).success).toBe(false);
        expect(sendSUIParametersSchema.safeParse({ to: "0x" + "ZZ".repeat(32), amount: 1_000_000_000 }).success).toBe(false);
    });
    it("accepts a well-formed Sui address", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 1_000_000_000 }).success).toBe(true);
    });
    it("rejects fractional amounts (MIST unit ambiguity: 1.5 MIST is 9 orders below 1.5 SUI)", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 1.5 }).success).toBe(false);
    });
    it("rejects zero and negative amounts", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 0 }).success).toBe(false);
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: -1_000_000_000 }).success).toBe(false);
    });
});
