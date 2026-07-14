/**
 * MissingInfoDetector
 *
 * Inspects the AI context and answered questions to determine
 * which information categories are still missing.
 */
import type { AIContext } from "../ai-engine/types";
import type { MissingInfo } from "./types";

interface AnsweredQuestion {
  category: string;
  answered: boolean;
  answer:   string | null;
}

export class MissingInfoDetector {
  detect(ctx: AIContext | null, answers: AnsweredQuestion[]): MissingInfo {
    const answered = (category: string) => {
      const q = answers.find(a => a.category === category);
      return !!(q?.answered && q.answer && q.answer.trim().length > 0 && q.answer.toLowerCase() !== "none");
    };

    // ─── Env vars ─────────────────────────────────────────────────────────────
    const requiredVars = ctx?.environment?.required ?? [];
    const hasEnvDocs   = ctx?.environment?.hasDocumentation ?? false;
    const hasEnvFile   = ctx?.environment?.hasExampleFile   ?? false;
    const envVars      = requiredVars.length === 0 && !hasEnvDocs && !hasEnvFile && !answered("environment");

    // ─── Secrets ──────────────────────────────────────────────────────────────
    const secrets = ctx ? ctx.environment?.committedSecrets ?? false : false;

    // ─── OAuth ────────────────────────────────────────────────────────────────
    const authProviders = ctx?.security?.authProviders ?? [];
    const hasOAuth = authProviders.some(p =>
      p.toLowerCase().includes("oauth") ||
      p.toLowerCase().includes("google") ||
      p.toLowerCase().includes("github") ||
      p.toLowerCase().includes("auth0"),
    );
    const oauthConfig = hasOAuth && !answered("authentication");

    // ─── Repository ───────────────────────────────────────────────────────────
    const repositoryUrl = !answered("repository");

    // ─── Domain ───────────────────────────────────────────────────────────────
    const customDomain = !answered("domain");

    // ─── Database ─────────────────────────────────────────────────────────────
    const detectedDbs    = ctx?.databases ?? [];
    const databaseSelection = detectedDbs.length > 0 && !answered("database");

    // ─── Hosting ─────────────────────────────────────────────────────────────
    const hostingSelection = !answered("hosting");

    // ─── AI provider ─────────────────────────────────────────────────────────
    const hasAI = ctx?.services?.hasAIProviders ?? false;
    const aiProvider = hasAI && !answered("ai_provider");

    return {
      envVars,
      secrets,
      oauthConfig,
      repositoryUrl,
      customDomain,
      databaseSelection,
      hostingSelection,
      aiProvider,
    };
  }
}

export const missingInfoDetector = new MissingInfoDetector();
