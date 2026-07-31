import { logger } from "../lib/logger";
import { deploymentRunRepository } from "./deployment-run-repository";
import { deploymentLogRepository } from "./deployment-log-repository";
import { deploymentOrchestrator } from "./deployment-orchestrator";
import type { DeploymentRun, DeploymentLog, StartDeploymentInput, DeploymentPayloadInput } from "./types";

export class DeploymentService {
  private static instance: DeploymentService;
  static getInstance(): DeploymentService {
    if (!DeploymentService.instance)
      DeploymentService.instance = new DeploymentService();
    return DeploymentService.instance;
  }

  /** Start a new deployment run. Returns immediately with the queued run. */
  async start(input: StartDeploymentInput): Promise<DeploymentRun> {
    const run = await deploymentRunRepository.create(
      input.projectId,
      input.planId ?? null,
      // Store payload and steps filter in metadata so they persist with the run record.
      { startedVia: "api", payload: input.payload ?? null, steps: input.steps ?? null },
    );

    // Fire-and-forget — pipeline updates status/logs in DB
    deploymentOrchestrator.run(run.id, input.projectId, input.planId ?? null, input.payload, input.steps).catch((err) => {
      logger.error({ err, runId: run.id }, "Unhandled error in deployment pipeline");
    });

    return run;
  }

  async getById(id: string): Promise<DeploymentRun | null> {
    return deploymentRunRepository.findById(id);
  }

  async listByProject(projectId: string): Promise<DeploymentRun[]> {
    return deploymentRunRepository.listByProject(projectId);
  }

  async listAll(): Promise<DeploymentRun[]> {
    return deploymentRunRepository.listAll();
  }

  async getLogs(runId: string): Promise<DeploymentLog[]> {
    return deploymentLogRepository.listByRun(runId);
  }

  async cancel(id: string): Promise<DeploymentRun | null> {
    const run = await deploymentRunRepository.findById(id);
    if (!run) return null;
    if (run.status === "completed" || run.status === "failed" || run.status === "cancelled") return run;

    await deploymentRunRepository.setStatus(id, "cancelled", { completedAt: new Date() });
    await deploymentLogRepository.append(id, "cancel", "warning", "Deployment cancelled by user");
    return deploymentRunRepository.findById(id);
  }

  async retry(id: string): Promise<DeploymentRun | null> {
    const original = await deploymentRunRepository.findById(id);
    if (!original) return null;

    // Restore the original deployment payload from metadata so the retried run
    // has the same context: build commands, env vars, provider selections,
    // and database provider detected at the time the original run was started.
    // Without this, STEP 4 would have no database context and targetResult.database
    // would be null, causing the Neon step to be skipped on every retry.
    const payload = (original.metadata?.payload ?? undefined) as DeploymentPayloadInput | undefined;

    return this.start({ projectId: original.projectId, planId: original.planId, payload });
  }
}

export const deploymentService = DeploymentService.getInstance();
