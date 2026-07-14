import type { WorkflowType, WorkflowContext, RunnerOptions } from "./types";
import { workflowRegistry } from "./workflow-registry";
import { workflowRunner } from "./workflow-runner";
import { workflowRepository } from "./workflow-repository";
import { createWorkflowContext } from "./workflow-context";
import { logger } from "../lib/logger";

// ============================================================
// WorkflowScheduler — triggers workflow runs by type or id.
// ============================================================

export class WorkflowScheduler {
  /** Start a workflow run for the latest registered definition of the given type. */
  async triggerByType(
    type: WorkflowType,
    context: Partial<WorkflowContext> = {},
    options: RunnerOptions = {},
  ): Promise<string | null> {
    const definition = workflowRegistry.getLatestByType(type);
    if (!definition) {
      logger.warn({ type }, "WorkflowScheduler: no definition registered for type");
      return null;
    }

    const fullContext = createWorkflowContext(context);
    const run = await workflowRunner.start(definition, fullContext, options);
    logger.info({ runId: run.id, type }, "WorkflowScheduler: triggered run");
    return run.id;
  }

  /** Start a workflow run by definition id. */
  async triggerById(
    definitionId: string,
    context: Partial<WorkflowContext> = {},
    options: RunnerOptions = {},
  ): Promise<string> {
    const definition = workflowRegistry.get(definitionId);
    if (!definition) {
      throw new Error(`WorkflowScheduler: definition "${definitionId}" not found`);
    }

    const fullContext = createWorkflowContext(context);
    const run = await workflowRunner.start(definition, fullContext, options);
    logger.info({ runId: run.id, definitionId }, "WorkflowScheduler: triggered run");
    return run.id;
  }

  /** Cancel all active runs for a project. */
  async cancelProjectRuns(projectId: string): Promise<number> {
    const runs = await workflowRepository.listRuns(projectId);
    const active = runs.filter((r) =>
      r.status === "running" || r.status === "waiting" || r.status === "paused" || r.status === "retrying",
    );
    let cancelled = 0;
    for (const run of active) {
      try {
        await workflowRunner.cancel(run.id);
        cancelled++;
      } catch {
        // ignore — run may have just completed
      }
    }
    return cancelled;
  }
}

export const workflowScheduler = new WorkflowScheduler();
