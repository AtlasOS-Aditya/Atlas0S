// ──────────────────────────────────────────────────────────────────────────────
// Provider Comparison Engine
// Side-by-side comparison of multiple providers with pros/cons/tradeoffs
// Strategy Pattern
// ──────────────────────────────────────────────────────────────────────────────

import type {
  ProviderMetadata,
  ProviderComparisonResult,
  ComparisonDimension,
} from "./types";

const COMPARISON_DIMENSIONS = [
  "Pricing",
  "Framework Support",
  "Region Coverage",
  "Scaling",
  "Developer Experience",
  "Free Tier",
  "Monitoring",
  "Custom Domains",
  "Limitations",
] as const;

export class ProviderComparisonEngine {

  compare(providers: ProviderMetadata[]): ProviderComparisonResult {
    if (providers.length < 2) {
      throw new Error("At least 2 providers required for comparison");
    }

    const dimensions = this._scoreDimensions(providers);
    const pros        = this._buildPros(providers);
    const cons        = this._buildCons(providers);
    const tradeoffs   = this._buildTradeoffs(providers);
    const estimatedCost = this._estimateCost(providers);
    const overallScores = this._overallScores(providers, dimensions);

    // Recommendation = highest overall score
    const sorted = Object.entries(overallScores).sort(([, a], [, b]) => b - a);
    const recommendation = sorted[0][0];
    const winner = providers.find((p) => p.id === recommendation)!;
    const runnerUp = providers.find((p) => p.id === sorted[1]?.[0]);

    const recommendationReason = runnerUp
      ? `${winner.name} scores ${Math.round(overallScores[winner.id])} vs ${runnerUp.name}'s ${Math.round(overallScores[runnerUp.id])} across all dimensions.`
      : `${winner.name} is the clear choice with a score of ${Math.round(overallScores[winner.id])}.`;

    return {
      providers,
      dimensions,
      pros,
      cons,
      tradeoffs,
      estimatedCost,
      recommendation,
      recommendationReason,
      overallScores,
    };
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private _scoreDimensions(providers: ProviderMetadata[]): ComparisonDimension[] {
    return [
      this._dim(providers, "Pricing",            (p) => this._pricingScore(p)),
      this._dim(providers, "Framework Support",   (p) => p.supportedFrameworks.length * 5),
      this._dim(providers, "Region Coverage",     (p) => p.regions.length * 10),
      this._dim(providers, "Scaling",             (p) => this._scalingScore(p)),
      this._dim(providers, "Developer Experience",(p) => this._dxScore(p)),
      this._dim(providers, "Free Tier",           (p) => p.freeTierAvailable ? 100 : 0),
      this._dim(providers, "Monitoring",          (p) => p.monitoringBuiltin ? 100 : 30),
      this._dim(providers, "Custom Domains",      (p) => p.customDomainsSupport ? 100 : 0),
      this._dim(providers, "Limitations",         (p) => Math.max(0, 100 - p.knownLimitations.length * 15)),
    ];
  }

  private _dim(
    providers: ProviderMetadata[],
    name: string,
    scorer: (p: ProviderMetadata) => number
  ): ComparisonDimension {
    const raw: Record<string, number> = {};
    for (const p of providers) raw[p.id] = scorer(p);

    // Normalize to 0–100
    const max = Math.max(...Object.values(raw));
    const weights: Record<string, number> = {};
    for (const [id, v] of Object.entries(raw)) {
      weights[id] = max > 0 ? Math.round((v / max) * 100) : 0;
    }

    const winnerEntry = Object.entries(weights).sort(([, a], [, b]) => b - a)[0];
    const winner = winnerEntry[0];
    const winnerName = providers.find((p) => p.id === winner)!.name;

    return {
      name,
      weights,
      winner,
      explanation: `${winnerName} leads in ${name.toLowerCase()}.`,
    };
  }

  private _pricingScore(p: ProviderMetadata): number {
    let score = 50;
    if (p.freeTierAvailable) score += 30;
    if (p.pricing.usageBased) score += 10;
    if (p.pricing.tiers.length >= 3) score += 10;
    return score;
  }

  private _scalingScore(p: ProviderMetadata): number {
    const modelScores: Record<string, number> = {
      serverless: 90,
      edge:       95,
      container:  80,
      managed:    75,
      hybrid:     85,
      vm:         60,
      "self-hosted": 40,
    };
    return modelScores[p.scalingModel] ?? 60;
  }

  private _dxScore(p: ProviderMetadata): number {
    let score = 50;
    if (p.customDomainsSupport) score += 10;
    if (p.sslSupport)           score += 10;
    if (p.monitoringBuiltin)    score += 15;
    score += Math.min(p.knownAdvantages.length * 5, 25);
    score -= Math.min(p.knownLimitations.length * 5, 20);
    return Math.max(0, Math.min(100, score));
  }

  private _buildPros(providers: ProviderMetadata[]): Record<string, string[]> {
    const pros: Record<string, string[]> = {};
    for (const p of providers) {
      const list: string[] = [...p.knownAdvantages.slice(0, 5)];
      if (p.freeTierAvailable) list.push("Free tier available");
      if (p.customDomainsSupport) list.push("Custom domains supported");
      if (p.monitoringBuiltin) list.push("Built-in monitoring");
      pros[p.id] = list;
    }
    return pros;
  }

  private _buildCons(providers: ProviderMetadata[]): Record<string, string[]> {
    const cons: Record<string, string[]> = {};
    for (const p of providers) {
      const list: string[] = [...p.knownLimitations.slice(0, 5)];
      if (!p.freeTierAvailable) list.push("No free tier");
      if (!p.customDomainsSupport) list.push("No custom domains on free");
      if (!p.monitoringBuiltin) list.push("No built-in monitoring");
      cons[p.id] = list;
    }
    return cons;
  }

  private _buildTradeoffs(providers: ProviderMetadata[]): string[] {
    const tradeoffs: string[] = [];

    // Scaling model differences
    const scalingModels = new Set(providers.map((p) => p.scalingModel));
    if (scalingModels.size > 1) {
      tradeoffs.push(
        `Scaling models differ: ${providers.map((p) => `${p.name} (${p.scalingModel})`).join(" vs ")}.`
      );
    }

    // Free tier
    const freeProviders = providers.filter((p) => p.freeTierAvailable).map((p) => p.name);
    const paidProviders = providers.filter((p) => !p.freeTierAvailable).map((p) => p.name);
    if (freeProviders.length && paidProviders.length) {
      tradeoffs.push(`Free tier: ${freeProviders.join(", ")} offer free tiers; ${paidProviders.join(", ")} do not.`);
    }

    // Region coverage
    const sorted = [...providers].sort((a, b) => b.regions.length - a.regions.length);
    if (sorted[0].regions.length !== sorted[sorted.length - 1].regions.length) {
      tradeoffs.push(
        `Region coverage: ${sorted[0].name} has ${sorted[0].regions.length} regions vs ${sorted[sorted.length - 1].name}'s ${sorted[sorted.length - 1].regions.length}.`
      );
    }

    // Limitations count
    const byLimitations = [...providers].sort((a, b) => a.knownLimitations.length - b.knownLimitations.length);
    if (byLimitations[0].knownLimitations.length < byLimitations[byLimitations.length - 1].knownLimitations.length) {
      tradeoffs.push(
        `${byLimitations[0].name} has fewer known limitations than ${byLimitations[byLimitations.length - 1].name}.`
      );
    }

    return tradeoffs;
  }

  private _estimateCost(providers: ProviderMetadata[]): Record<string, string> {
    const costs: Record<string, string> = {};
    for (const p of providers) {
      const freeTier = p.pricing.tiers.find((t) => t.tier === "free");
      const starterTier = p.pricing.tiers.find((t) => t.tier === "starter" || t.tier === "pro");
      if (freeTier && freeTier.monthlyCost === 0) {
        costs[p.id] = "Free tier available";
      } else if (starterTier) {
        const cost = starterTier.monthlyCost;
        costs[p.id] = typeof cost === "number" ? `From $${cost}/month` : `${cost}`;
      } else {
        costs[p.id] = "Usage-based";
      }
    }
    return costs;
  }

  private _overallScores(
    providers: ProviderMetadata[],
    dimensions: ComparisonDimension[]
  ): Record<string, number> {
    const totals: Record<string, number> = {};
    for (const p of providers) totals[p.id] = 0;

    for (const dim of dimensions) {
      for (const p of providers) {
        totals[p.id] += (dim.weights[p.id] ?? 0);
      }
    }

    // Average across dimensions
    for (const id of Object.keys(totals)) {
      totals[id] = Math.round(totals[id] / dimensions.length);
    }
    return totals;
  }
}

export const providerComparisonEngine = new ProviderComparisonEngine();
