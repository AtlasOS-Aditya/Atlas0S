/**
 * System Settings Repository — key/value store for platform settings
 */
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  systemSettingsTable,
  DEFAULT_SYSTEM_SETTINGS,
  type SystemSettingsConfig,
} from "@workspace/db/schema";

const SETTINGS_KEY = "platform";

export class SystemSettingsRepository {
  async get(): Promise<SystemSettingsConfig> {
    const rows = await db
      .select()
      .from(systemSettingsTable)
      .where(eq(systemSettingsTable.key, SETTINGS_KEY))
      .limit(1);

    if (rows.length === 0) {
      await this.initialize();
      return DEFAULT_SYSTEM_SETTINGS;
    }

    return rows[0]!.value as SystemSettingsConfig;
  }

  async update(
    patch: Partial<SystemSettingsConfig>,
  ): Promise<SystemSettingsConfig> {
    const current = await this.get();
    const updated = { ...current, ...patch };

    await db
      .insert(systemSettingsTable)
      .values({ key: SETTINGS_KEY, value: updated })
      .onConflictDoUpdate({
        target: systemSettingsTable.key,
        set: { value: updated },
      });

    return updated;
  }

  private async initialize(): Promise<void> {
    await db
      .insert(systemSettingsTable)
      .values({ key: SETTINGS_KEY, value: DEFAULT_SYSTEM_SETTINGS })
      .onConflictDoNothing();
  }
}

export const systemSettingsRepository = new SystemSettingsRepository();
