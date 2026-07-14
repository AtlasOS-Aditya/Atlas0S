import { CostEstimate, CostBreakdownItem, ProviderRecommendation } from "./types";

// ─── Free Tier Knowledge ──────────────────────────────────────────────────────

const FREE_TIER_INFO: Record<string, { limit: string; description: string }> = {
  Vercel: { limit: "100 GB bandwidth, 100 serverless function invocations/day", description: "Hobby plan includes generous limits for personal projects" },
  Netlify: { limit: "100 GB bandwidth, 300 build minutes/month", description: "Free tier covers most small-to-medium sites" },
  "Cloudflare Pages": { limit: "Unlimited bandwidth, unlimited deployments", description: "Cloudflare Pages has the most generous free hosting tier" },
  Render: { limit: "750 hours/month, spins down after 15 min inactivity", description: "Free web services have cold starts but are useful for demos" },
  Neon: { limit: "0.5 GB storage, 3 GB data transfer/month", description: "Serverless PostgreSQL with scale-to-zero on free tier" },
  Supabase: { limit: "500 MB DB, 1 GB storage, 2 GB bandwidth", description: "Projects pause after 1 week of inactivity on free tier" },
  Upstash: { limit: "10,000 commands/day, 256 MB storage", description: "Serverless Redis with per-request pricing" },
  "Cloudflare R2": { limit: "10 GB storage, 1M Class A operations/month", description: "Zero egress fees make R2 very cost-effective" },
  Clerk: { limit: "10,000 MAU, unlimited organizations", description: "Generous free tier covers most early-stage apps" },
  "Firebase Hosting": { limit: "1 GB storage, 10 GB bandwidth/month", description: "Google-backed static hosting with free tier" },
};

// ─── Provider Cost Ranges ─────────────────────────────────────────────────────

const PROVIDER_COSTS: Record<string, { min: number; max: number; freeTier: boolean }> = {
  Vercel: { min: 0, max: 20, freeTier: true },
  Netlify: { min: 0, max: 19, freeTier: true },
  "Cloudflare Pages": { min: 0, max: 5, freeTier: true },
  Render: { min: 0, max: 25, freeTier: true },
  Railway: { min: 5, max: 40, freeTier: false },
  "Fly.io": { min: 0, max: 30, freeTier: true },
  Neon: { min: 0, max: 19, freeTier: true },
  Supabase: { min: 0, max: 25, freeTier: true },
  PlanetScale: { min: 39, max: 100, freeTier: false },
  "MongoDB Atlas": { min: 0, max: 57, freeTier: true },
  Upstash: { min: 0, max: 10, freeTier: true },
  "Cloudflare R2": { min: 0, max: 15, freeTier: true },
  "AWS S3": { min: 2, max: 30, freeTier: false },
  Clerk: { min: 0, max: 25, freeTier: true },
  Auth0: { min: 0, max: 23, freeTier: true },
  OpenAI: { min: 5, max: 100, freeTier: false },
  Anthropic: { min: 5, max: 80, freeTier: false },
  "Google Gemini": { min: 0, max: 60, freeTier: true },
};

// ─── Service Labels ───────────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, string> = {
  frontend: "Frontend Hosting",
  backend: "Backend Hosting",
  database: "Database",
  storage: "Object Storage",
  authentication: "Authentication",
  ai_provider: "AI Provider",
};

// ─── Cost Estimator ───────────────────────────────────────────────────────────

export class CostEstimator {
  estimate(recommendations: ProviderRecommendation[]): CostEstimate {
    const breakdown: CostBreakdownItem[] = [];
    let totalMin = 0;
    let totalMax = 0;
    let anyFreeTier = false;

    for (const rec of recommendations) {
      const costs = PROVIDER_COSTS[rec.providerName];
      const freeTierInfo = FREE_TIER_INFO[rec.providerName];
      const label = ROLE_LABELS[rec.role] ?? rec.role;

      if (costs) {
        totalMin += costs.min;
        totalMax += costs.max;
        if (costs.freeTier) anyFreeTier = true;

        breakdown.push({
          service: label,
          provider: rec.providerName,
          monthlyMin: costs.min === 0 ? "$0" : `$${costs.min}`,
          monthlyMax: `$${costs.max}`,
          freeTier: costs.freeTier,
          freeTierLimit: freeTierInfo?.limit,
        });
      } else {
        // Fallback: parse from the estimated monthly cost string
        breakdown.push({
          service: label,
          provider: rec.providerName,
          monthlyMin: "$0",
          monthlyMax: rec.estimatedMonthlyCost,
          freeTier: rec.estimatedMonthlyCost.startsWith("$0"),
        });
      }
    }

    const scalingLimits = this.buildScalingLimits(recommendations);
    const freeTierDescriptions = recommendations
      .map((r) => FREE_TIER_INFO[r.providerName]?.description)
      .filter(Boolean) as string[];

    return {
      totalMonthlyMin: totalMin === 0 ? "$0" : `$${totalMin}`,
      totalMonthlyMax: `$${totalMax}+`,
      freeTierEligible: anyFreeTier,
      freeTierDescription:
        anyFreeTier && freeTierDescriptions.length > 0
          ? `This stack is eligible for free tiers. ${freeTierDescriptions[0]}`
          : "This stack does not qualify for significant free tiers.",
      breakdown,
      scalingLimits,
    };
  }

  private buildScalingLimits(recommendations: ProviderRecommendation[]): string[] {
    const limits: string[] = [];

    for (const rec of recommendations) {
      const info = FREE_TIER_INFO[rec.providerName];
      if (info) {
        limits.push(`${rec.providerName}: ${info.limit}`);
      }
    }

    if (limits.length === 0) {
      limits.push("All selected providers have pay-as-you-go pricing — costs scale with usage.");
    }

    limits.push(
      "Estimate total cost at 10x current traffic for capacity planning.",
      "Set billing alerts on all cloud providers to prevent unexpected charges."
    );

    return limits;
  }
}

export const costEstimator = new CostEstimator();
