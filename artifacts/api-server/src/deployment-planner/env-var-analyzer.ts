import { AIContext } from "../ai-engine/types";
import { EnvVarItem, ProviderRecommendation } from "./types";

// ─── Common env vars by provider ─────────────────────────────────────────────

/**
 * Vars that host platforms inject automatically at runtime.
 * They should be visible in the plan (so the user knows they exist) but
 * must never be flagged as "missing" — the user cannot and should not supply them.
 */
const AUTO_PROVIDED_VARS = new Set([
  "VERCEL_URL",
  "RENDER_EXTERNAL_URL",
  "RAILWAY_PUBLIC_DOMAIN",
]);

const PROVIDER_ENV_VARS: Record<string, Array<{ name: string; description: string; sensitive: boolean }>> = {
  Vercel: [
    { name: "VERCEL_URL", description: "Automatically set by Vercel — the deployment URL", sensitive: false },
  ],
  Render: [
    { name: "RENDER_EXTERNAL_URL", description: "Automatically set by Render — the public URL", sensitive: false },
  ],
  Neon: [
    { name: "DATABASE_URL", description: "PostgreSQL connection string from Neon dashboard", sensitive: true },
  ],
  Supabase: [
    { name: "SUPABASE_URL", description: "Your Supabase project URL", sensitive: false },
    { name: "SUPABASE_ANON_KEY", description: "Public anon key for Supabase client", sensitive: true },
    { name: "SUPABASE_SERVICE_ROLE_KEY", description: "Service role key for server-side Supabase access", sensitive: true },
  ],
  PlanetScale: [
    { name: "DATABASE_URL", description: "MySQL connection string from PlanetScale", sensitive: true },
  ],
  "MongoDB Atlas": [
    { name: "MONGODB_URI", description: "MongoDB Atlas connection string", sensitive: true },
  ],
  Upstash: [
    { name: "UPSTASH_REDIS_REST_URL", description: "Upstash Redis REST endpoint", sensitive: false },
    { name: "UPSTASH_REDIS_REST_TOKEN", description: "Upstash Redis authentication token", sensitive: true },
  ],
  "Cloudflare R2": [
    { name: "R2_ACCOUNT_ID", description: "Cloudflare account ID", sensitive: false },
    { name: "R2_ACCESS_KEY_ID", description: "R2 access key ID", sensitive: true },
    { name: "R2_SECRET_ACCESS_KEY", description: "R2 secret access key", sensitive: true },
    { name: "R2_BUCKET_NAME", description: "Name of the R2 bucket", sensitive: false },
  ],
  "AWS S3": [
    { name: "AWS_ACCESS_KEY_ID", description: "AWS access key ID", sensitive: true },
    { name: "AWS_SECRET_ACCESS_KEY", description: "AWS secret access key", sensitive: true },
    { name: "AWS_REGION", description: "AWS region (e.g. us-east-1)", sensitive: false },
    { name: "S3_BUCKET_NAME", description: "Name of the S3 bucket", sensitive: false },
  ],
  Clerk: [
    { name: "CLERK_PUBLISHABLE_KEY", description: "Clerk frontend publishable key", sensitive: false },
    { name: "CLERK_SECRET_KEY", description: "Clerk backend secret key", sensitive: true },
    { name: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", description: "Clerk publishable key for Next.js", sensitive: false },
  ],
  Auth0: [
    { name: "AUTH0_DOMAIN", description: "Your Auth0 tenant domain", sensitive: false },
    { name: "AUTH0_CLIENT_ID", description: "Auth0 application client ID", sensitive: false },
    { name: "AUTH0_CLIENT_SECRET", description: "Auth0 application client secret", sensitive: true },
  ],
  OpenAI: [
    { name: "OPENAI_API_KEY", description: "OpenAI API key from platform.openai.com", sensitive: true },
  ],
  Anthropic: [
    { name: "ANTHROPIC_API_KEY", description: "Anthropic API key from console.anthropic.com", sensitive: true },
  ],
  "Google Gemini": [
    { name: "GOOGLE_AI_API_KEY", description: "Google AI Studio API key", sensitive: true },
  ],
  Railway: [
    { name: "DATABASE_URL", description: "Database connection string from Railway dashboard", sensitive: true },
    { name: "RAILWAY_PUBLIC_DOMAIN", description: "Automatically set by Railway — the public domain", sensitive: false },
  ],
};

// ─── Env Var Analyzer ─────────────────────────────────────────────────────────

export class EnvVarAnalyzer {
  analyze(ctx: AIContext, recommendations: ProviderRecommendation[]): EnvVarItem[] {
    const items: EnvVarItem[] = [];
    const seen = new Set<string>();

    // 1. Add detected vars from AI context (required + optional)
    const requiredVars = ctx.environment?.required ?? [];
    const optionalVars = ctx.environment?.optional ?? [];

    for (const name of requiredVars) {
      if (!seen.has(name)) {
        seen.add(name);
        items.push({
          name,
          description: "Required environment variable detected in your project",
          category: "required",
          detected: true,
          missing: false,
          sensitive: this.isSensitive(name),
        });
      }
    }

    for (const name of optionalVars) {
      if (!seen.has(name)) {
        seen.add(name);
        items.push({
          name,
          description: "Optional environment variable detected in your project",
          category: "optional",
          detected: true,
          missing: false,
          sensitive: this.isSensitive(name),
        });
      }
    }

    // 2. Add provider-specific vars
    for (const rec of recommendations) {
      const providerVars = PROVIDER_ENV_VARS[rec.providerName] ?? [];
      for (const pv of providerVars) {
        if (!seen.has(pv.name)) {
          seen.add(pv.name);
          const isAutoProvided = AUTO_PROVIDED_VARS.has(pv.name);
          items.push({
            name: pv.name,
            description: pv.description,
            category: "required",
            detected: requiredVars.includes(pv.name) || optionalVars.includes(pv.name),
            // Auto-provided vars are never "missing" — the platform injects them
            missing: !isAutoProvided && !requiredVars.includes(pv.name) && !optionalVars.includes(pv.name),
            sensitive: pv.sensitive,
            provider: rec.providerName,
            autoProvided: isAutoProvided,
          });
        }
      }
    }

    // Sort: detected first, then by sensitivity (sensitive first), then alphabetical
    return items.sort((a, b) => {
      if (a.detected !== b.detected) return a.detected ? -1 : 1;
      if (a.missing !== b.missing) return a.missing ? -1 : 1;
      if (a.sensitive !== b.sensitive) return a.sensitive ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  private isSensitive(name: string): boolean {
    const lower = name.toLowerCase();
    return (
      lower.includes("secret") ||
      lower.includes("key") ||
      lower.includes("token") ||
      lower.includes("password") ||
      lower.includes("credential") ||
      lower.includes("uri") ||
      lower.includes("url") ||
      lower.includes("dsn")
    );
  }
}

export const envVarAnalyzer = new EnvVarAnalyzer();
