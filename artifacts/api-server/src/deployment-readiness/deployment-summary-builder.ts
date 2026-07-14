/**
 * DeploymentSummaryBuilder
 *
 * Builds a deployment summary from AI context and provider recommendations.
 */
import { v4 as uuidv4 } from "uuid";
import type { AIContext } from "../ai-engine/types";
import type { DeploymentSummary } from "./types";
import { providerEngineService } from "../provider-engine/provider-engine-service";

interface AnsweredQuestion {
  category: string;
  answered: boolean;
  answer:   string | null;
}

function estimateMonthlyCost(
  hosting: string | null,
  database: string | null,
): string {
  const isFreeTier = (s: string | null) =>
    s && ["vercel", "netlify", "neon", "supabase", "railway", "render"].some(p =>
      s.toLowerCase().includes(p),
    );

  if (!hosting && !database) return "Unknown";
  if (isFreeTier(hosting) && isFreeTier(database)) return "$0 / month (free tier)";
  if (isFreeTier(hosting) || isFreeTier(database))  return "$0–$20 / month";
  return "$20–$100 / month";
}

function estimateDeploymentTime(ctx: AIContext | null): string {
  if (!ctx) return "Unknown";
  const fileCount = ctx.dependencies?.total ?? 0;
  if (fileCount > 200)  return "15–30 minutes";
  if (fileCount > 50)   return "5–15 minutes";
  return "2–5 minutes";
}

export class DeploymentSummaryBuilder {
  build(
    projectId: string,
    reportId:  string,
    readinessScore: number,
    ctx: AIContext | null,
    answers: AnsweredQuestion[],
  ): DeploymentSummary {
    // ─── Detected tech stack ──────────────────────────────────────────────────
    const frameworks    = ctx?.frameworks ?? [];
    const frontendFw    = frameworks.find(f => f.category === "frontend" || f.category === "fullstack");
    const backendFw     = frameworks.find(f => f.category === "backend");
    const databases     = ctx?.databases ?? [];

    const detectedFrontend       = frontendFw?.name ?? null;
    const detectedBackend        = backendFw?.name ?? (frontendFw?.category === "fullstack" ? frontendFw.name : null);
    const detectedDatabase       = databases[0]?.name ?? null;
    const detectedOrm            = databases[0]?.ormName ?? null;
    const detectedPackageManager = ctx?.build?.packageManager ?? null;

    // ─── Recommendations (from answers or provider engine) ────────────────────
    const hostingAnswer  = answers.find(a => a.category === "hosting" && a.answered)?.answer ?? null;
    const databaseAnswer = answers.find(a => a.category === "database" && a.answered)?.answer ?? null;

    let recommendedHosting:  string | null = hostingAnswer;
    let recommendedDatabase: string | null = databaseAnswer ?? detectedDatabase;

    // If no answer, ask provider engine
    if (!recommendedHosting && ctx) {
      try {
        const profile = providerEngineService.buildProfile({
          frameworks: frameworks.map(f => f.name),
          languages:  (ctx.languages ?? []).map(l => l.name),
          databases:  databases.map(d => d.name),
          dependencies: [
            ...(ctx.dependencies?.production ?? []).map(d => d.name),
            ...(ctx.dependencies?.development ?? []).map(d => d.name),
          ],
          budget: "free",
        });
        const discovery = providerEngineService.discover(profile);
        recommendedHosting  = discovery.recommendations["hosting"]  ?? null;
        if (!recommendedDatabase) {
          recommendedDatabase = discovery.recommendations["database"] ?? null;
        }
      } catch {
        // provider engine unavailable — skip
      }
    }

    const estimatedMonthlyCost    = estimateMonthlyCost(recommendedHosting, recommendedDatabase);
    const estimatedDeploymentTime = estimateDeploymentTime(ctx);
    const deploymentConfidence    = Math.round(readinessScore * 0.9); // slightly conservative

    return {
      id:  uuidv4(),
      projectId,
      reportId,
      detectedFrontend,
      detectedBackend,
      detectedDatabase,
      detectedOrm,
      detectedPackageManager,
      recommendedHosting,
      recommendedDatabase,
      estimatedMonthlyCost,
      estimatedDeploymentTime,
      deploymentConfidence,
      readinessScore,
      generatedAt: new Date().toISOString(),
    };
  }
}

export const deploymentSummaryBuilder = new DeploymentSummaryBuilder();
