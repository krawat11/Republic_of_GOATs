import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@fixtures$/, replacement: fileURLToPath(new URL("./fixtures/index.ts", import.meta.url)) },
      { find: /^@fixtures\//, replacement: fileURLToPath(new URL("./fixtures/", import.meta.url)) },
      { find: /^@\//, replacement: fileURLToPath(new URL("./src/", import.meta.url)) },
      // "server-only" throws outside a React Server environment; tests run server code directly.
      { find: /^server-only$/, replacement: fileURLToPath(new URL("./scripts/empty.js", import.meta.url)) },
    ],
  },
  test: {
    include: ["src/**/*.test.ts", "fixtures/**/*.test.ts"],
    environment: "node",
  },
});
