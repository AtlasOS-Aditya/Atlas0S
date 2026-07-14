import { db } from "@workspace/db";
import { projectAiContextTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

/**
 * ContextVersioning — manages version numbers for AI context snapshots.
 * Mirrors the pattern used by GraphRepository.getNextVersion.
 */
export class ContextVersioning {
  async getNextVersion(projectId: string): Promise<number> {
    const rows = await db
      .select({ version: projectAiContextTable.version })
      .from(projectAiContextTable)
      .where(eq(projectAiContextTable.projectId, projectId))
      .orderBy(desc(projectAiContextTable.version))
      .limit(1);

    return rows.length > 0 ? (rows[0]!.version + 1) : 1;
  }

  async getLatestVersion(projectId: string): Promise<number | null> {
    const rows = await db
      .select({ version: projectAiContextTable.version })
      .from(projectAiContextTable)
      .where(eq(projectAiContextTable.projectId, projectId))
      .orderBy(desc(projectAiContextTable.version))
      .limit(1);

    return rows.length > 0 ? rows[0]!.version : null;
  }
}

export const contextVersioning = new ContextVersioning();
