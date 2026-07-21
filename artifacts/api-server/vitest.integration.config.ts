import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.integration.test.ts"],
    reporters: ["verbose"],
    globalSetup: ["./src/test-setup/require-database-url.ts"],
  },
});
