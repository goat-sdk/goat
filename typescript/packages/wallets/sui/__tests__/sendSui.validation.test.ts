import { describe, expect, it } from "vitest";
// eslint-disable-next-line import/no-cycle
import { sendSUIParametersSchema } from "../src/sendSui.plugin";

describe("sendSUI input validation", () => {
    const addr = "0x" + "a".repeat(64);
    it("rejects malformed addresses", () => {
        expect(sendSUIParametersSchema.safeParse({ to: "0xzzz", amount: 1 }).success).toBe(false);
        expect(sendSUIParametersSchema.safeParse({ to: "DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBXVTZ4qcYeUiUY", amount: 1 }).success).toBe(false);
    });
    it("rejects non-positive amounts", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 0 }).success).toBe(false);
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: -5 }).success).toBe(false);
    });
    it("rejects unsafe amounts", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 9007199254740992 }).success).toBe(false);
    });
    it("accepts valid input", () => {
        expect(sendSUIParametersSchema.safeParse({ to: addr, amount: 1.5 }).success).toBe(true);
    });
});
