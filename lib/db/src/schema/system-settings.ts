import { pgTable, text, bigint, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const systemSettingsTable = pgTable("system_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const insertSystemSettingSchema = createInsertSchema(
  systemSettingsTable,
);

export const selectSystemSettingSchema =
  createSelectSchema(systemSettingsTable);

export type InsertSystemSetting = z.infer<typeof insertSystemSettingSchema>;
export type SystemSetting = typeof systemSettingsTable.$inferSelect;

// Default settings object shape (not a DB table, just a typed config)
export interface SystemSettingsConfig {
  maxUploadSizeBytes: number;
  allowedFileExtensions: string[];
  storageQuotaBytes: number;
  maintenanceMode: boolean;
  platformName: string;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsConfig = {
  maxUploadSizeBytes: 100 * 1024 * 1024, // 100MB
  allowedFileExtensions: [".zip"],
  storageQuotaBytes: 10 * 1024 * 1024 * 1024, // 10GB
  maintenanceMode: false,
  platformName: "Atlas OS",
};
