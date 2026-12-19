import { transform } from "@swc/core";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [
        {
            name: "valid8-swc-decorators",
            enforce: "pre",
            async transform(code, id) {
                if (!id.endsWith(".ts") || id.includes("node_modules")) return null;
                const result = await transform(code, {
                    filename: id,
                    jsc: {
                        parser: { syntax: "typescript", decorators: true },
                        transform: { legacyDecorator: true, decoratorMetadata: true },
                        target: "es2022",
                    },
                    module: { type: "es6" },
                    sourceMaps: true,
                });
                return { code: result.code, map: result.map };
            },
        },
    ],
});
