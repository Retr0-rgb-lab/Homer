import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Multi-process CLI / stress spawns on Windows often exceed 5s under full suite load
    testTimeout: 15_000,
  },
});
