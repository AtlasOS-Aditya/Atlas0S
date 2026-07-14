import type {
  WorkflowDefinitionData,
  WorkflowRunData,
  WorkflowHistoryEntry,
  WorkflowContext,
  WorkflowType,
  ControlAction,
  RunnerOptions,
} from "./types";
import { workflowRegistry } from "./workflow-registry";
import { workflowRepository } from "./workflow-repository";
import { workflowRunner } from "./workflow-runner";
import { workflowScheduler } from "./workflow-scheduler";
import { WorkflowValidator } from "./workflow-validator";
import { workflowPluginRegistry } from "./plugins/plugin-interface";
import { WORKFLOW_TEMPLATES } from "./templates/index";
import { createWorkflowContext } from "./workflow-context";
import { logger } from "../lib/logger";

// ============================================================
// WorkflowEngineService — public façade (Singleton)
// ============================================================

export class WorkflowEngineService {
  constructor() {
    this._loadTemplates();
  }

  // ---- Definitions ----

  async listDefinitions(): Promise<WorkflowDefinitionData[]> {
    // Registry is the source of truth (in-memory); sync DB in background
    return workflowRegistry.list();
  }

  async getDefinition(id: string): Promise<WorkflowDefinitionData | null> {
    return workflowRegistry.get(id) ?? workflowRepository.getDefinition(id);
  }

  async registerDefinition(def: WorkflowDefinitionData): Promise<WorkflowDefinitionData> {
    const validation = WorkflowValidator.validateDefinition(def);
    if (!validation.valid) {
      throw new Error(`Invalid workflow definition: ${validation.errors.join("; ")}`);
    }
    workflowRegistry.register(def);
    await workflowRepository.saveDefinition(def);
    logger.info({ definitionId: def.id, type: def.type }, "Workflow definition registered");
    return def;
  }

  // ---- Runs ----

  async startRun(
    definitionId: string,
    context: Partial<WorkflowContext> = {},
    options: RunnerOptions = {},
  ): Promise<WorkflowRunData> {
    const definition = workflowRegistry.get(definitionId) ?? await workflowRepository.getDefinition(definitionId);
    if (!definition) throw new Error(`Workflow definition "${definitionId}" not found`);

    let fullContext = createWorkflowContext(context);

    // Run enrichment plugins
    fullContext = await workflowPluginRegistry.runEnrichment(fullContext);

    // Inject action handlers from plugins
    const actionMap = workflowPluginRegistry.buildActionMap();
    fullContext = {
      ...fullContext,
      metadata: { ...fullContext.metadata, actions: actionMap },
    };

    return workflowRunner.start(definition, fullContext, options);
  }

  async startRunByType(
    type: WorkflowType,
    context: Partial<WorkflowContext> = {},
    options: RunnerOptions = {},
  ): Promise<string | null> {
    return workflowScheduler.triggerByType(type, context, options);
  }

  async getRun(id: string): Promise<WorkflowRunData | null> {
    return workflowRepository.getRun(id);
  }

  async listRuns(projectId?: string, limit = 50): Promise<WorkflowRunData[]> {
    return workflowRepository.listRuns(projectId, limit);
  }

  async controlRun(
    runId: string,
    action: ControlAction,
    variables?: Record<string, unknown>,
  ): Promise<void> {
    switch (action) {
      case "pause":
        return workflowRunner.pause(runId);
      case "resume":
        return workflowRunner.resume(runId, variables);
      case "cancel":
        return workflowRunner.cancel(runId);
      default:
        throw new Error(`Unknown control action: ${action}`);
    }
  }

  async provideInput(runId: string, variables: Record<string, unknown>): Promise<void> {
    return workflowRunner.provideInput(runId, variables);
  }

  async getRunHistory(runId: string): Promise<WorkflowHistoryEntry[]> {
    return workflowRepository.getHistory(runId);
  }

  // ---- Templates ----

  private _loadTemplates(): void {
    for (const template of WORKFLOW_TEMPLATES) {
      workflowRegistry.register(template);
      // Persist async (fire-and-forget; idempotent upsert)
      workflowRepository.saveDefinition(template).catch((err) => {
        logger.warn({ err, definitionId: template.id }, "Failed to persist workflow template");
      });
    }
    logger.info({ count: WORKFLOW_TEMPLATES.length }, "Workflow templates loaded");
  }
}

export const workflowEngineService = new WorkflowEngineService();
