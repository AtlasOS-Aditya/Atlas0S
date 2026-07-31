/**
 * Deployment Orchestrator
 *
 * Runs the full deployment pipeline asynchronously:
 *   1. Preparing   — validate plan, credentials, repository
 *   2. Frontend    — deploy to Vercel
 *   3. Backend     — deploy to Render
 *   4. Database    — connect Neon
 *   5. Complete / Failed
 *
 * The orchestrator is fire-and-forget from the HTTP handler's perspective.
 * Status + logs are written to the DB; the client polls.
 */
import { logger } from "../lib/logger";
import { deploymentRunRepository } from "./deployment-run-repository";
import { deploymentLogRepository } from "./deployment-log-repository";
import { vercelDeployer } from "./vercel-deployer";
import { renderDeployer } from "./render-deployer";
import { neonConnector } from "./neon-connector";
import { credentialService } from "../credential-vault/credential-service";
import { deploymentPlanService } from "../deployment-planner/deployment-plan-service";
import { repositoryRepository } from "../repository-connector/repository-repository";
import { projectSettingsRepository } from "../repository-connector/project-settings-repository";
import { db } from "@workspace/db";
import { credentials } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import type { DeploymentRunStatus, ProviderDeployResult, DeploymentPayloadInput } from "./types";
import { deploymentTargetSelector } from "./deployment-target-selector";
import { validationMatrix } from "./validation-matrix";

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function log(
  runId: string,
  step: string,
  level: "info" | "success" | "warning" | "error",
  message: string,
  provider?: string,
): Promise<void> {
  try {
    await deploymentLogRepository.append(runId, step, level, message, provider);
  } catch (err) {
    logger.error({ err, runId }, "Failed to write deployment log");
  }
}

async function setStatus(runId: string, status: DeploymentRunStatus, extra?: Parameters<typeof deploymentRunRepository.setStatus>[2]): Promise<void> {
  try {
    await deploymentRunRepository.setStatus(runId, status, extra);
  } catch (err) {
    logger.error({ err, runId, status }, "Failed to update deployment run status");
  }
}

/** Find the first credential for a given provider (prefers valid, falls back to untested) */
async function findCredential(provider: "vercel" | "render" | "neon"): Promise<{ id: string; decrypted: string } | null> {
  const rows = await db
    .select()
    .from(credentials)
    .where(eq(credentials.provider, provider));

  // Prefer valid, then untested
  const valid = rows.find((r) => r.status === "valid");
  const untested = rows.find((r) => r.status === "untested");
  const chosen = valid ?? untested;
  if (!chosen) return null;

  const decrypted = await credentialService.getDecryptedValue(chosen.id);
  if (!decrypted) return null;

  return { id: chosen.id, decrypted };
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────

export class DeploymentOrchestrator {
  async run(
    runId: string,
    projectId: string,
    planId: string | null,
    payload?: DeploymentPayloadInput,
    steps?: Array<"frontend" | "backend" | "database">,
  ): Promise<void> {
    // When `steps` is provided it acts as an allowlist — only the named steps run.
    // When omitted (undefined) every step runs (preserves existing behaviour).
    const runFrontend  = !steps || steps.includes("frontend");
    const runBackend   = !steps || steps.includes("backend");
    const runDatabase  = !steps || steps.includes("database");

    logger.info({ runId, projectId, hasPayload: !!payload, payloadStatus: payload?.status, steps: steps ?? "all" }, "Deployment pipeline starting");

    // ── STEP 1: Preparing ────────────────────────────────────────────────────

    await setStatus(runId, "preparing");
    await log(runId, "validate", "info", "Starting deployment pipeline...");

    // Validate deployment plan
    let projectName = "atlas-project";
    if (planId) {
      await log(runId, "validate", "info", `Loading deployment plan ${planId}...`);
      const plan = await deploymentPlanService.getPlanById(planId);
      if (!plan) {
        await log(runId, "validate", "error", `Deployment plan ${planId} not found`);
        await setStatus(runId, "failed", { errorMessage: "Deployment plan not found" });
        return;
      }
      projectName = plan.projectSummary?.name ?? projectName;
      await log(runId, "validate", "success", `Deployment plan loaded — confidence ${plan.overallConfidence}%`);
    } else {
      await log(runId, "validate", "info", "No deployment plan specified — proceeding with project defaults");
    }

    // Validate credentials
    await log(runId, "validate", "info", "Checking provider credentials...");
    const vercelCred = await findCredential("vercel");
    const renderCred = await findCredential("render");
    const neonCred = await findCredential("neon");

    const missingProviders: string[] = [];
    if (!vercelCred) missingProviders.push("Vercel");
    if (!renderCred) missingProviders.push("Render");
    if (!neonCred) missingProviders.push("Neon");

    if (missingProviders.length === 3) {
      const msg = "No provider credentials found — add Vercel, Render, and Neon credentials in the Vault";
      await log(runId, "validate", "error", msg);
      await setStatus(runId, "failed", { errorMessage: msg });
      return;
    }

    if (vercelCred) await log(runId, "validate", "success", "Vercel credential found");
    else await log(runId, "validate", "warning", "No Vercel credential — frontend deployment will be skipped");
    if (renderCred) await log(runId, "validate", "success", "Render credential found");
    else await log(runId, "validate", "warning", "No Render credential — backend deployment will be skipped");
    if (neonCred) await log(runId, "validate", "success", "Neon credential found");
    else await log(runId, "validate", "warning", "No Neon credential — database connection will be skipped");

    // Validate repository
    await log(runId, "validate", "info", "Checking repository connection...");
    const settings = await projectSettingsRepository.getByProject(projectId);
    let repoOwner: string | null = null;
    let repoName: string | null = null;
    let repoUrl: string | null = null;
    let branch = "main";

    if (settings?.repositoryId) {
      const repo = await repositoryRepository.findById(settings.repositoryId);
      if (repo) {
        repoOwner = repo.repoOwner;
        repoName = repo.repoName;
        repoUrl = repo.repoUrl;
        branch = settings.branch ?? repo.branch ?? "main";
        await log(runId, "validate", "success", `Repository connected: ${repoOwner}/${repoName} @ ${branch}`);
      } else {
        await log(runId, "validate", "warning", "Configured repository not found — using project name fallback");
      }
    } else {
      // Try any repo linked to this project
      const repos = await repositoryRepository.findByProject(projectId);
      if (repos[0]) {
        repoOwner = repos[0].repoOwner;
        repoName = repos[0].repoName;
        repoUrl = repos[0].repoUrl;
        branch = repos[0].branch ?? "main";
        await log(runId, "validate", "success", `Repository found: ${repoOwner}/${repoName} @ ${branch}`);
      } else {
        await log(runId, "validate", "warning", "No repository connected to this project — providers will create a project without a linked repo");
      }
    }

    await log(runId, "validate", "success", "Validation complete — starting deployment pipeline");

    // Log payload receipt and extract resolved values for the deployers.
    if (payload) {
      await log(runId, "validate", "info",
        `Deployment payload received — status: ${payload.status}` +
        (payload.missingRequirements.length > 0
          ? ` — missing: ${payload.missingRequirements.join(", ")}`
          : " — all required values present"),
      );
      await log(runId, "validate", "info",
        `Payload: frontend=${payload.frontend.framework}→${payload.frontend.provider}, ` +
        `backend=${payload.backend.runtime}→${payload.backend.provider}, ` +
        `database=${payload.database.provider}, ` +
        `confidence=${payload.metadata.confidence}%`,
      );
    }

    // ── Extract resolved payload values for provider deployers ───────────────
    // Values of "UNKNOWN", "DETECTED", or "N/A" are sentinels — not passed to providers.
    const isSentinel = (v: string | undefined): boolean =>
      !v || v === "UNKNOWN" || v === "DETECTED" || v === "N/A";
    const resolved = (v: string | undefined): string | undefined =>
      isSentinel(v) ? undefined : v;

    const payloadFrontendBuildCmd  = resolved(payload?.frontend.buildCommand);
    const payloadFrontendOutputDir = resolved(payload?.frontend.outputDirectory);
    const payloadBackendStartCmd   = resolved(payload?.backend.startCommand);

    // Only pass env vars whose values are actual strings (not sentinels).
    const payloadEnvVars: Record<string, string> | undefined = payload
      ? (() => {
          const filtered = Object.fromEntries(
            Object.entries(payload.environment).filter(([, v]) => !isSentinel(v)),
          );
          return Object.keys(filtered).length > 0 ? filtered : undefined;
        })()
      : undefined;

    // ── Select deployment targets ─────────────────────────────────────────────
    // Deterministic rule engine — maps payload metadata to concrete provider
    // decisions. Pure function; no API calls, no DB access.
    const targetResult = payload ? deploymentTargetSelector.select(payload) : null;

    if (targetResult) {
      await log(runId, "validate", "info",
        `Target selection: ${targetResult.selectionSummary}`,
      );
      if (targetResult.frontend) {
        await log(runId, "validate", "info",
          `Frontend → ${targetResult.frontend.provider} [${targetResult.frontend.confidence}]: ${targetResult.frontend.reason}`,
        );
      }
      if (targetResult.backend) {
        await log(runId, "validate", "info",
          `Backend → ${targetResult.backend.provider} [${targetResult.backend.confidence}]: ${targetResult.backend.reason}`,
        );
      }
      if (targetResult.database) {
        await log(runId, "validate", "info",
          `Database → ${targetResult.database.provider} [${targetResult.database.confidence}]: ${targetResult.database.reason}`,
        );
      }
    }

    // Vercel framework slug — maps display name (e.g. "Next.js") to the Vercel
    // API slug (e.g. "nextjs"). Fixes Sprint T3 Blocker #2: previously the raw
    // display name was forwarded, which is not a valid Vercel framework identifier.
    const vercelFrameworkSlug: string | null =
      targetResult?.frontend?.frameworkSlug
        ?? (payload?.frontend.framework
            ? (deploymentTargetSelector.getVercelFrameworkSlug(payload.frontend.framework) ?? null)
            : null);

    // Render service type from selector: "web_service" (default) or "static_site".
    // Fixes Sprint T3 Blocker #4: previously always "web_service" regardless of stack.
    const renderServiceType = (targetResult?.backend?.serviceType ?? "web_service") as "web_service" | "static_site";

    // ── Validation Matrix (LB-005) ────────────────────────────────────────────
    // Pure deterministic check — runs after target selection, before any
    // provider deployer is invoked. shouldHalt aborts on FAIL-grade items.

    await log(runId, "validate", "info", "Running pre-deployment validation matrix...");
    const validationReport = validationMatrix.validate({
      payload,
      targetResult,
      hasVercelCred: !!vercelCred,
      hasRenderCred: !!renderCred,
      hasNeonCred:   !!neonCred,
      hasRepo:       !!(repoOwner && repoName),
    });

    for (const item of validationReport.items) {
      const level =
        item.severity === "PASS"    ? "success" :
        item.severity === "WARNING" ? "warning"  : "error";
      const badge = `[${item.severity}] ${item.code}`;
      const detail = item.severity !== "PASS" ? ` — ${item.description}` : "";
      await log(runId, "validate", level, `${badge}: ${item.title}${detail}`);
    }

    const matrixSummary =
      `Validation matrix: ${validationReport.passed} passed, ` +
      `${validationReport.warnings} warning(s), ` +
      `${validationReport.failures} failure(s)`;
    await log(
      runId, "validate",
      validationReport.failures > 0 ? "error" : "success",
      matrixSummary,
    );

    if (validationReport.shouldHalt) {
      const failCodes = validationReport.items
        .filter((i) => i.severity === "FAIL")
        .map((i) => i.code)
        .join(", ");
      const msg = `Deployment blocked by validation failure(s): ${failCodes}`;
      await log(runId, "validate", "error", msg);
      await setStatus(runId, "failed", { errorMessage: msg });
      return;
    }

    // ── STEP 2: Deploy Frontend (Vercel) ─────────────────────────────────────

    let frontendUrl: string | undefined;
    let backendUrl: string | undefined;
    let databaseUrl: string | undefined;

    if (!runFrontend) {
      await log(runId, "frontend", "info", "Frontend step skipped (not included in this run's scope)");
    } else if (vercelCred) {
      await setStatus(runId, "deploying_frontend");
      await log(runId, "frontend", "info", "Deploying frontend to Vercel...", "Vercel");

      let vercelResult: ProviderDeployResult;
      try {
        vercelResult = await vercelDeployer.deploy({
          token: vercelCred.decrypted,
          projectName,
          // Pass null when no real repo — deployer creates project without git link
          // and skips the build trigger (auto-deploy fires on first push).
          repoOwner: repoOwner,
          repoName: repoName,
          branch,
          // Use the API slug (e.g. "nextjs") instead of the display name
          // (e.g. "Next.js"). null = let Vercel auto-detect from the repo.
          framework: vercelFrameworkSlug,
          buildCommand: payloadFrontendBuildCmd,
          outputDirectory: payloadFrontendOutputDir,
          envVars: payloadEnvVars,
        });
      } catch (err: unknown) {
        vercelResult = {
          success: false,
          message: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
          logs: [],
        };
      }

      // Write provider logs
      for (const entry of vercelResult.logs) {
        await log(runId, "frontend", entry.level, entry.message, "Vercel");
      }

      if (vercelResult.success) {
        frontendUrl = vercelResult.url;
        await setStatus(runId, "deploying_frontend", { frontendUrl, frontendProvider: "Vercel" });
        await log(runId, "frontend", "success", `Frontend deployed: ${frontendUrl}`, "Vercel");
      } else {
        await log(runId, "frontend", "warning", "Frontend deployment failed — continuing with remaining steps", "Vercel");
      }
    }

    // ── STEP 3: Deploy Backend (Render) ──────────────────────────────────────
    // Render requires a valid GitHub/GitLab repo URL — it cannot create a service
    // without one. Skip this step and emit a clear advisory when no repo is linked.

    if (!runBackend) {
      await log(runId, "backend", "info", "Backend step skipped (not included in this run's scope)");
    } else if (renderCred && !repoUrl && !(repoOwner && repoName)) {
      await log(runId, "backend", "warning",
        "Skipping Render — no repository is connected to this project. " +
        "Link a GitHub repository via Repositories → Connect, then retry to deploy the backend.",
        "Render",
      );
    } else if (renderCred) {
      await setStatus(runId, "deploying_backend");
      await log(runId, "backend", "info", "Deploying backend to Render...", "Render");

      const resolvedRepoUrl = repoUrl ?? `https://github.com/${repoOwner}/${repoName}`;

      let renderResult: ProviderDeployResult;
      try {
        renderResult = await renderDeployer.deploy({
          token: renderCred.decrypted,
          projectName,
          repoUrl: resolvedRepoUrl,
          branch,
          startCommand: payloadBackendStartCmd,
          outputDirectory: payloadFrontendOutputDir,
          envVars: payloadEnvVars,
          // Selector-determined service type: "web_service" (default) or "static_site"
          serviceType: renderServiceType,
        });
      } catch (err: unknown) {
        renderResult = {
          success: false,
          message: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
          logs: [],
        };
      }

      for (const entry of renderResult.logs) {
        await log(runId, "backend", entry.level, entry.message, "Render");
      }

      if (renderResult.success) {
        backendUrl = renderResult.url;
        await setStatus(runId, "deploying_backend", { backendUrl, backendProvider: "Render" });
        await log(runId, "backend", "success", `Backend deployed: ${backendUrl}`, "Render");
      } else {
        await log(runId, "backend", "warning", "Backend deployment failed — continuing with remaining steps", "Render");
      }
    }

    // ── STEP 4: Connect Database (Neon) ──────────────────────────────────────
    //
    // dbDecision is:
    //   undefined  → no payload was sent; proceed (preserve pre-payload behaviour)
    //   null       → payload present, selector found no database layer → skip
    //   TargetDecision with provider !== "Neon" → different DB (MongoDB, MySQL…) → skip
    //   TargetDecision with provider === "Neon"  → proceed

    if (!runDatabase) {
      await log(runId, "database", "info", "Database step skipped (not included in this run's scope)");
    } else if (neonCred) {
      const dbDecision = targetResult?.database;

      if (dbDecision === null) {
        // Payload was present but no database layer was detected for this project.
        await log(runId, "database", "info",
          "No database layer detected for this project — skipping Neon step",
        );
      } else if (dbDecision !== undefined && dbDecision.provider !== "Neon") {
        // A non-Neon database was selected (e.g. MongoDB Atlas, PlanetScale, SQLite).
        // Automatic provisioning for this provider is not yet supported.
        await log(runId, "database", "info",
          `Database provider "${dbDecision.provider}" is not yet supported for automatic provisioning — skipping Neon step`,
        );
      } else {
        // Proceed: either no payload context (dbDecision === undefined) or provider is Neon.
        await setStatus(runId, "connecting_database");
        await log(runId, "database", "info", "Connecting to Neon database...", "Neon");

        let neonResult: ProviderDeployResult;
        try {
          neonResult = await neonConnector.connect({
            token: neonCred.decrypted,
            // Pass the Atlas project name so the connector can find or create
            // a matching Neon project (e.g. "atlas-my-project").
            projectName,
          });
        } catch (err: unknown) {
          neonResult = {
            success: false,
            message: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
            logs: [],
          };
        }

        for (const entry of neonResult.logs) {
          await log(runId, "database", entry.level, entry.message, "Neon");
        }

        if (neonResult.success) {
          databaseUrl = neonResult.url;
          await setStatus(runId, "connecting_database", { databaseUrl, databaseProvider: "Neon" });
          await log(runId, "database", "success", "Database connected", "Neon");
        } else {
          await log(runId, "database", "warning", "Database connection failed", "Neon");
        }
      }
    }

    // ── STEP 5: Complete ──────────────────────────────────────────────────────

    const atLeastOneSucceeded = frontendUrl ?? backendUrl ?? databaseUrl;

    if (atLeastOneSucceeded) {
      await log(runId, "complete", "success", "Deployment pipeline completed");
      if (frontendUrl) await log(runId, "complete", "info", `Frontend: ${frontendUrl}`);
      if (backendUrl) await log(runId, "complete", "info", `Backend: ${backendUrl}`);
      if (databaseUrl) await log(runId, "complete", "info", `Database: ${databaseUrl}`);

      await setStatus(runId, "completed", {
        frontendUrl,
        backendUrl,
        databaseUrl,
        frontendProvider: frontendUrl ? "Vercel" : undefined,
        backendProvider: backendUrl ? "Render" : undefined,
        databaseProvider: databaseUrl ? "Neon" : undefined,
        completedAt: new Date(),
      });
    } else {
      const msg = "All provider deployments failed — check credentials and try again";
      await log(runId, "complete", "error", msg);
      await setStatus(runId, "failed", { errorMessage: msg, completedAt: new Date() });
    }

    logger.info({ runId, projectId, status: atLeastOneSucceeded ? "completed" : "failed" }, "Deployment pipeline finished");
  }
}

export const deploymentOrchestrator = new DeploymentOrchestrator();
