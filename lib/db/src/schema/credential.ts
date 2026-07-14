import { pgTable, text, timestamp, pgEnum } from "drizzle-orm/pg-core";

export const credentialProviderEnum = pgEnum("credential_provider", [
  "github",
  "vercel",
  "render",
  "neon",
]);

export const credentialStatusEnum = pgEnum("credential_status", [
  "untested",
  "valid",
  "invalid",
]);

export const credentials = pgTable("credentials", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  provider: credentialProviderEnum("provider").notNull(),
  encryptedValue: text("encrypted_value").notNull(),
  hint: text("hint"),
  status: credentialStatusEnum("status").notNull().default("untested"),
  lastTestedAt: timestamp("last_tested_at"),
  testMessage: text("test_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
