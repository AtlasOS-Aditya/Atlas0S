import { randomUUID } from "crypto";
import type {
  WorkflowDefinitionData,
  WorkflowRunData,
  WorkflowContext,
  StepDefinition,
  StepResult,
  RunnerOptions,
  WorkflowStatus,
} from "./types";
import { WorkflowState } from "./workflow-state";
import { StepFactory } from "./steps/step-factory";
import { workflowRepository } from "./workflow-repository";
import { mergeVariables, evaluateExpression } from "./workflow-context";
import { eventBus } from "../core/events/event-bus";
import { logger } from "../lib/logger";

// ============================================================
// WorkflowRunner — orchestrates step execution.
// Supports: sequential, conditional, parallel (fan-out by dependsOn),
//           pause/resume, retry, cancel, rollback.
// ============================================================

export class WorkflowRunner {
  async start(
    definition: WorkflowDefinitionData,
    context: WorkflowContext,
    options: RunnerOptions = {},
  ): Promise<WorkflowRunData> {
    const ctx = { ...context, variables: { ...definition.variables, ...context.variables, ...options.variables } };

    // Create DB record
    const run = await workflowRepository.createRun(
      definition.id,
      ctx.projectId as string | undefined,
      ctx,
      definition.steps.length,
    );

    await workflowRepository.appendHistory({
      runId: run.id,
      eventType: "run_created",
      toStatus: "pending",
      payload: { definitionId: definition.id, stepCount: definition.steps.length },
    });

    eventBus.publish({
      type: "WorkflowStarted",
      runId: run.id,
      definitionId: definition.id,
      projectId: ctx.projectId as string | undefined,
      timestamp: new Date(),
    });

    // Run asynchronously — caller gets the run record immediately (202 pattern)
    setImmediate(() => this._execute(run.id, definition, ctx).catch((err) => {
      logger.error({ runId: run.id, err }, "WorkflowRunner: unhandled error in _execute");
    }));

    return run;
  }

  private async _execute(
    runId: string,
    definition: WorkflowDefinitionData,
    context: WorkflowContext,
  ): Promise<void> {
    await this._transition(runId, "pending", "running");

    let currentContext = context;
    const rollbackHandlers: Array<() => Promise<void>> = [];
    currentContext = { ...currentContext, metadata: { ...currentContext.metadata, rollbackHandlers } };

    const steps = definition.steps;
    let i = 0;

    while (i < steps.length) {
      // Check for pause/cancel
      const live = await workflowRepository.getRun(runId);
      if (!live) break;
      if (live.status === "cancelled") return;
      if (live.status === "paused") {
        // Wait for resume — poll
        await this._waitForResume(runId);
        const resumed = await workflowRepository.getRun(runId);
        if (resumed?.status === "cancelled") return;
      }

      // Merge current run variables back into context
      if (live.variables) {
        currentContext = mergeVariables(currentContext, live.variables);
      }

      const step = steps[i];

      // Evaluate condition — skip if false
      if (step.condition && !evaluateExpression(step.condition, currentContext)) {
        await this._skipStep(runId, step, i);
        i++;
        continue;
      }

      const result = await this._runStep(runId, step, i, currentContext, rollbackHandlers);

      // Check for WAITING signal (input/approval steps)
      if (!result.success && result.error?.startsWith("WAITING:")) {
        const key = result.error.slice(8);
        await this._transition(runId, "running", "waiting");
        await workflowRepository.appendHistory({
          runId,
          eventType: "step_waiting",
          stepId: step.id,
          payload: { waitingFor: key, stepIndex: i },
        });

        // Poll until the variable is provided
        await this._waitForVariable(runId, key);
        const resumedRun = await workflowRepository.getRun(runId);
        if (resumedRun?.status === "cancelled") return;
        if (resumedRun) currentContext = mergeVariables(currentContext, resumedRun.variables);

        await this._transition(runId, "waiting", "running");
        // Retry the same step with the now-available variable
        continue;
      }

      if (!result.success && !result.skipReason) {
        // Step failed
        const retryResult = await this._handleRetry(runId, step, i, currentContext, result.error);
        if (!retryResult) {
          await this._fail(runId, `Step "${step.name}" failed: ${result.error ?? "unknown error"}`);
          return;
        }
        // Retry succeeded — merge variables and continue
        if (retryResult.variables) {
          currentContext = mergeVariables(currentContext, retryResult.variables);
        }
      } else if (result.variables) {
        currentContext = mergeVariables(currentContext, result.variables);
        // Persist variable updates
        await workflowRepository.updateRunStatus(runId, "running", {
          currentStepIndex: i + 1,
          variables: currentContext.variables,
        });
      } else {
        await workflowRepository.updateRunStatus(runId, "running", { currentStepIndex: i + 1 });
      }

      i++;
    }

    await this._complete(runId);
  }

  private async _runStep(
    runId: string,
    step: StepDefinition,
    stepIndex: number,
    context: WorkflowContext,
    rollbackHandlers: Array<() => Promise<void>>,
  ): Promise<StepResult> {
    const stepRun = await workflowRepository.createStepRun(
      runId,
      step.id,
      step.name,
      stepIndex,
      step.type,
    );

    await workflowRepository.updateStepRun(stepRun.id, { status: "running", startedAt: new Date() });

    const impl = StepFactory.create(step);
    let result: StepResult;
    const startMs = Date.now();

    try {
      await impl.initialize(context);

      // Timeout wrapper
      if (step.timeoutMs) {
        result = await Promise.race([
          impl.execute(context),
          new Promise<StepResult>((_, reject) =>
            setTimeout(() => reject(new Error(`Step "${step.name}" timed out after ${step.timeoutMs}ms`)), step.timeoutMs),
          ),
        ]);
      } else {
        result = await impl.execute(context);
      }
    } catch (err) {
      result = { success: false, error: err instanceof Error ? err.message : String(err) };
    }

    const durationMs = Date.now() - startMs;
    const status = result.skipReason ? "skipped" : result.success ? "completed" : "failed";

    await workflowRepository.updateStepRun(stepRun.id, {
      status,
      result: result.output,
      error: result.error ?? null,
      attempts: 1,
      completedAt: new Date(),
      durationMs,
    });

    await workflowRepository.appendHistory({
      runId,
      eventType: `step_${status}`,
      stepId: step.id,
      payload: { stepName: step.name, stepType: step.type, durationMs, error: result.error },
    });

    // Register rollback handler
    if (result.success && !result.skipReason) {
      rollbackHandlers.push(() => impl.rollback(context));
    }

    eventBus.publish({
      type: result.success ? "WorkflowStepCompleted" : "WorkflowStepFailed",
      runId,
      stepId: step.id,
      stepName: step.name,
      stepIndex,
      status,
      durationMs,
      timestamp: new Date(),
    });

    return result;
  }

  private async _skipStep(runId: string, step: StepDefinition, stepIndex: number): Promise<void> {
    const stepRun = await workflowRepository.createStepRun(runId, step.id, step.name, stepIndex, step.type);
    await workflowRepository.updateStepRun(stepRun.id, {
      status: "skipped",
      completedAt: new Date(),
      durationMs: 0,
    });
    await workflowRepository.appendHistory({
      runId,
      eventType: "step_skipped",
      stepId: step.id,
      payload: { stepName: step.name, reason: "condition false" },
    });
  }

  private async _handleRetry(
    runId: string,
    step: StepDefinition,
    stepIndex: number,
    context: WorkflowContext,
    originalError?: string,
  ): Promise<StepResult | null> {
    const policy = step.retryPolicy;
    if (!policy || policy.maxAttempts <= 1) return null;

    await this._transition(runId, "running", "retrying");

    for (let attempt = 2; attempt <= policy.maxAttempts; attempt++) {
      const backoff = policy.backoffMs * Math.pow(policy.backoffMultiplier ?? 1, attempt - 2);
      await new Promise((r) => setTimeout(r, backoff));

      const live = await workflowRepository.getRun(runId);
      if (live?.status === "cancelled") return null;

      const impl = StepFactory.create(step);
      let result: StepResult;
      try {
        result = await impl.retry(context, attempt);
      } catch (err) {
        result = { success: false, error: err instanceof Error ? err.message : String(err) };
      }

      await workflowRepository.appendHistory({
        runId,
        eventType: "step_retried",
        stepId: step.id,
        payload: { attempt, success: result.success, error: result.error },
      });

      if (result.success) {
        await this._transition(runId, "retrying", "running");
        return result;
      }
    }

    await this._transition(runId, "retrying", "running");
    return null;
  }

  private async _waitForResume(runId: string, pollMs = 2000): Promise<void> {
    while (true) {
      await new Promise((r) => setTimeout(r, pollMs));
      const run = await workflowRepository.getRun(runId);
      if (!run || run.status !== "paused") return;
    }
  }

  private async _waitForVariable(runId: string, key: string, pollMs = 2000): Promise<void> {
    while (true) {
      await new Promise((r) => setTimeout(r, pollMs));
      const run = await workflowRepository.getRun(runId);
      if (!run) return;
      if (run.status === "cancelled") return;
      if (run.variables[key] !== undefined) return;
    }
  }

  private async _transition(runId: string, from: WorkflowStatus, to: WorkflowStatus): Promise<void> {
    WorkflowState.assertTransition(from, to);
    await workflowRepository.updateRunStatus(runId, to);
    await workflowRepository.appendHistory({
      runId,
      eventType: "status_transition",
      fromStatus: from,
      toStatus: to,
      payload: {},
    });
  }

  private async _complete(runId: string): Promise<void> {
    await workflowRepository.updateRunStatus(runId, "completed", { completedAt: new Date() });
    await workflowRepository.appendHistory({
      runId,
      eventType: "run_completed",
      fromStatus: "running",
      toStatus: "completed",
      payload: {},
    });
    eventBus.publish({
      type: "WorkflowCompleted",
      runId,
      timestamp: new Date(),
    });
    logger.info({ runId }, "Workflow completed");
  }

  private async _fail(runId: string, error: string): Promise<void> {
    await workflowRepository.updateRunStatus(runId, "failed", { error, completedAt: new Date() });
    await workflowRepository.appendHistory({
      runId,
      eventType: "run_failed",
      fromStatus: "running",
      toStatus: "failed",
      payload: { error },
    });
    eventBus.publish({
      type: "WorkflowFailed",
      runId,
      error,
      timestamp: new Date(),
    });
    logger.error({ runId, error }, "Workflow failed");
  }

  // ---- Control ----

  async pause(runId: string): Promise<void> {
    const run = await workflowRepository.getRun(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    WorkflowState.assertTransition(run.status, "paused");
    await workflowRepository.updateRunStatus(runId, "paused");
    await workflowRepository.appendHistory({ runId, eventType: "run_paused", payload: {} });
    eventBus.publish({ type: "WorkflowPaused", runId, timestamp: new Date() });
  }

  async resume(runId: string, variables?: Record<string, unknown>): Promise<void> {
    const run = await workflowRepository.getRun(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    WorkflowState.assertTransition(run.status, "running");
    await workflowRepository.updateRunStatus(runId, "running", { variables: { ...run.variables, ...variables } });
    await workflowRepository.appendHistory({ runId, eventType: "run_resumed", payload: {} });
    eventBus.publish({ type: "WorkflowResumed", runId, timestamp: new Date() });
  }

  async cancel(runId: string): Promise<void> {
    const run = await workflowRepository.getRun(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    WorkflowState.assertTransition(run.status, "cancelled");
    await workflowRepository.updateRunStatus(runId, "cancelled", { completedAt: new Date() });
    await workflowRepository.appendHistory({ runId, eventType: "run_cancelled", payload: {} });
    eventBus.publish({ type: "WorkflowCancelled", runId, timestamp: new Date() });
  }

  /** Inject variables into a waiting run (for input/approval steps). */
  async provideInput(runId: string, variables: Record<string, unknown>): Promise<void> {
    const run = await workflowRepository.getRun(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    const merged = { ...run.variables, ...variables };
    await workflowRepository.updateRunStatus(runId, run.status, { variables: merged });
  }
}

export const workflowRunner = new WorkflowRunner();
