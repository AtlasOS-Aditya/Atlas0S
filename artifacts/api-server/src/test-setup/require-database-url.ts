/**
 * Global setup for integration tests.
 *
 * Vitest runs this file once before any test files are loaded.
 * If DATABASE_URL is absent the process exits non-zero immediately so the
 * integration suite never silently passes in an environment without a real DB.
 */
export function setup(): void {
  if (!process.env.DATABASE_URL) {
    console.error(
      "\n" +
        "╔══════════════════════════════════════════════════════════════╗\n" +
        "║  INTEGRATION TESTS REQUIRE A DATABASE                        ║\n" +
        "║                                                              ║\n" +
        "║  DATABASE_URL is not set.  Set it to a PostgreSQL connection ║\n" +
        "║  string before running the integration suite:                ║\n" +
        "║                                                              ║\n" +
        "║    DATABASE_URL=postgres://... pnpm test:integration         ║\n" +
        "╚══════════════════════════════════════════════════════════════╝\n",
    );
    process.exit(1);
  }
}
