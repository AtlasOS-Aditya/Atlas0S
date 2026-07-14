import type { WorkflowDefinitionData, WorkflowType } from "./types";
import { logger } from "../lib/logger";

// ============================================================
// WorkflowRegistry — stores all known workflow definitions
// and allows plugins to register additional templates.
// Strategy Pattern: definitions are interchangeable strategies
// for the WorkflowRunner.
// ============================================================

export class WorkflowRegistry {
  private readonly definitions = new Map<string, WorkflowDefinitionData>();
  private readonly byType = new Map<WorkflowType, WorkflowDefinitionData[]>();

  register(definition: WorkflowDefinitionData): void {
    this.definitions.set(definition.id, definition);

    const existing = this.byType.get(definition.type as WorkflowType) ?? [];
    const replaced = existing.filter((d) => d.id !== definition.id);
    this.byType.set(definition.type as WorkflowType, [...replaced, definition]);

    logger.debug({ definitionId: definition.id, type: definition.type }, "Workflow definition registered");
  }

  get(id: string): WorkflowDefinitionData | undefined {
    return this.definitions.get(id);
  }

  getByType(type: WorkflowType): WorkflowDefinitionData[] {
    return this.byType.get(type) ?? [];
  }

  getLatestByType(type: WorkflowType): WorkflowDefinitionData | undefined {
    const defs = this.getByType(type);
    if (defs.length === 0) return undefined;
    return defs.reduce((a, b) => (a.version >= b.version ? a : b));
  }

  list(): WorkflowDefinitionData[] {
    return Array.from(this.definitions.values());
  }

  has(id: string): boolean {
    return this.definitions.has(id);
  }

  remove(id: string): boolean {
    const def = this.definitions.get(id);
    if (!def) return false;
    this.definitions.delete(id);
    const remaining = (this.byType.get(def.type as WorkflowType) ?? []).filter((d) => d.id !== id);
    this.byType.set(def.type as WorkflowType, remaining);
    return true;
  }

  clear(): void {
    this.definitions.clear();
    this.byType.clear();
  }
}

export const workflowRegistry = new WorkflowRegistry();
