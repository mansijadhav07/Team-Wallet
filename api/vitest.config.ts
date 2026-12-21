import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://wallet:wallet@localhost:5433/wallet",
      JWT_SECRET: "test-secret-test-secret-test-secret",
    },
    testTimeout: 30000,
    fileParallelism: false,
  },
});
