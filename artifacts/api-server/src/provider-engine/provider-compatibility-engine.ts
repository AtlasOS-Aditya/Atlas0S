// ──────────────────────────────────────────────────────────────────────────────
// Provider Compatibility Engine
// Computes multi-dimensional compatibility scores for project ↔ provider pairs
// Strategy Pattern
// ──────────────────────────────────────────────────────────────────────────────

import type {
  ProviderMetadata,
  ProjectProfile,
  CompatibilityScore,
  CompatibilityFactor,
  CompatibilityEngineOptions,
  DEFAULT_COMPATIBILITY_WEIGHTS,
} from "./types";
import { DEFAULT_COMPATIBILITY_WEIGHTS as WEIGHTS } from "./types";

export class ProviderCompatibilityEngine {
  constructor(private readonly opts: CompatibilityEngineOptions = WEIGHTS) {}

  /**
   * Score a single provider against a project profile.
   * Returns all 4 scores: compatibility, deploymentConfidence, riskScore, recommendationScore.
   */
  score(provider: ProviderMetadata, profile: ProjectProfile): CompatibilityScore {
    const factors: CompatibilityFactor[] = [];

    // 1. Framework match (0–1)
    const frameworkScore = this._frameworkScore(provider, profile);
    factors.push({
      dimension:  "Framework Support",
      score:      frameworkScore,
      weight:     this.opts.frameworkWeight,
      reason:     this._frameworkReason(provider, profile),
      impact:     frameworkScore >= 0.7 ? "positive" : frameworkScore >= 0.3 ? "neutral" : "negative",
    });

    // 2. Language match (0–1)
    const langScore = this._languageScore(provider, profile);
    factors.push({
      dimension:  "Language Support",
      score:      langScore,
      weight:     this.opts.languageWeight,
      reason:     this._languageReason(provider, profile),
      impact:     langScore >= 0.7 ? "positive" : langScore >= 0.3 ? "neutral" : "negative",
    });

    // 3. Region preference (0–1)
    const regionScore = this._regionScore(provider, profile);
    factors.push({
      dimension:  "Geographic Coverage",
      score:      regionScore,
      weight:     this.opts.regionWeight,
      reason:     provider.regions.length > 5 ? `${provider.regions.length} regions globally` : `${provider.regions.length} region(s)`,
      impact:     regionScore >= 0.7 ? "positive" : "neutral",
    });

    // 4. Pricing alignment (0–1)
    const pricingScore = this._pricingScore(provider, profile);
    factors.push({
      dimension:  "Pricing Fit",
      score:      pricingScore,
      weight:     this.opts.pricingWeight,
      reason:     this._pricingReason(provider, profile),
      impact:     pricingScore >= 0.7 ? "positive" : pricingScore >= 0.3 ? "neutral" : "negative",
    });

    // 5. Limits / capability fit (0–1)
    const limitsScore = this._limitsScore(provider, profile);
    factors.push({
      dimension:  "Capability Limits",
      score:      limitsScore,
      weight:     this.opts.limitWeight,
      reason:     "Evaluated memory, storage, and timeout limits",
      impact:     limitsScore >= 0.7 ? "positive" : "neutral",
    });

    // Weighted compatibility (0–100)
    const compatibilityScore = Math.round(
      (frameworkScore * this.opts.frameworkWeight +
       langScore      * this.opts.languageWeight  +
       regionScore    * this.opts.regionWeight     +
       pricingScore   * this.opts.pricingWeight    +
       limitsScore    * this.opts.limitWeight) * 100
    );

    // Deployment confidence: reduces when there are known limitations
    const limitationPenalty = Math.min(provider.knownLimitations.length * 4, 25);
    const deploymentConfidence = Math.max(0, Math.min(100,
      compatibilityScore - limitationPenalty + (provider.knownAdvantages.length * 2)
    ));

    // Risk score: lower = safer (0–100)
    const statusRisk = provider.status === "beta" ? 20 : provider.status === "deprecated" ? 60 : 0;
    const riskScore  = Math.max(0, Math.min(100,
      (100 - compatibilityScore) * 0.4 +
      provider.knownLimitations.length * 5 +
      statusRisk
    ));

    // Recommendation score
    const recommendationScore = Math.round(
      (compatibilityScore * 0.5 + deploymentConfidence * 0.3 + (100 - riskScore) * 0.2)
    );

    const summary = this._summarize(provider, compatibilityScore, riskScore);

    return {
      providerId:           provider.id,
      providerName:         provider.name,
      providerType:         provider.type,
      compatibilityScore,
      deploymentConfidence,
      riskScore,
      recommendationScore,
      factors,
      summary,
    };
  }

  /**
   * Score multiple providers and return ranked list.
   */
  scoreAll(providers: ProviderMetadata[], profile: ProjectProfile): CompatibilityScore[] {
    return providers
      .map((p) => this.score(p, profile))
      .sort((a, b) => b.recommendationScore - a.recommendationScore);
  }

  // ─── Private scoring methods ──────────────────────────────────────────────

  private _frameworkScore(provider: ProviderMetadata, profile: ProjectProfile): number {
    if (!profile.frameworks.length) return 0.8; // neutral if no requirement
    const matched = profile.frameworks.filter((f) =>
      provider.supportedFrameworks.some((sf) => sf.toLowerCase().includes(f.toLowerCase()))
    );
    return matched.length / profile.frameworks.length;
  }

  private _frameworkReason(provider: ProviderMetadata, profile: ProjectProfile): string {
    if (!profile.frameworks.length) return "No specific framework requirements";
    const matched = profile.frameworks.filter((f) =>
      provider.supportedFrameworks.some((sf) => sf.toLowerCase().includes(f.toLowerCase()))
    );
    if (!matched.length) return `Does not list support for: ${profile.frameworks.join(", ")}`;
    return `Supports ${matched.length}/${profile.frameworks.length} required frameworks: ${matched.join(", ")}`;
  }

  private _languageScore(provider: ProviderMetadata, profile: ProjectProfile): number {
    if (!profile.languages.length) return 0.8;
    const matched = profile.languages.filter((l) =>
      provider.supportedLanguages.some((sl) => sl.toLowerCase().includes(l.toLowerCase()))
    );
    return matched.length / profile.languages.length;
  }

  private _languageReason(provider: ProviderMetadata, profile: ProjectProfile): string {
    if (!profile.languages.length) return "No specific language requirements";
    const matched = profile.languages.filter((l) =>
      provider.supportedLanguages.some((sl) => sl.toLowerCase().includes(l.toLowerCase()))
    );
    return `${matched.length}/${profile.languages.length} languages supported`;
  }

  private _regionScore(provider: ProviderMetadata, profile: ProjectProfile): number {
    if (!profile.region) return Math.min(provider.regions.length / 5, 1);
    const hit = provider.regions.some((r) =>
      r.toLowerCase().includes(profile.region!.toLowerCase()) ||
      profile.region!.toLowerCase().includes(r.toLowerCase()) ||
      r === "global" || r === "global-edge"
    );
    return hit ? 1 : 0.4;
  }

  private _pricingScore(provider: ProviderMetadata, profile: ProjectProfile): number {
    if (!profile.budget) return 0.7;
    switch (profile.budget) {
      case "free":       return provider.freeTierAvailable ? 1 : 0;
      case "low":        return provider.freeTierAvailable ? 1 : 0.6;
      case "medium":     return 0.8;
      case "high":       return 0.9;
      case "enterprise": return 1;
      default:           return 0.7;
    }
  }

  private _pricingReason(provider: ProviderMetadata, profile: ProjectProfile): string {
    if (!profile.budget) return "Budget not specified";
    if (profile.budget === "free") {
      return provider.freeTierAvailable ? "Free tier available" : "No free tier — does not meet free budget";
    }
    return `${provider.pricing.tiers.length} pricing tier(s), usage-based: ${provider.pricing.usageBased}`;
  }

  private _limitsScore(provider: ProviderMetadata, profile: ProjectProfile): number {
    let score = 0.7; // baseline
    if (provider.memoryMb != null && provider.memoryMb >= 1024) score += 0.1;
    if (provider.execTimeoutSec != null && provider.execTimeoutSec >= 60) score += 0.1;
    if (provider.storageGb != null && provider.storageGb >= 1) score += 0.05;
    if (provider.bandwidthGb != null && provider.bandwidthGb >= 10) score += 0.05;
    return Math.min(score, 1);
  }

  private _summarize(provider: ProviderMetadata, compat: number, risk: number): string {
    const tier = compat >= 80 ? "Excellent" : compat >= 60 ? "Good" : compat >= 40 ? "Moderate" : "Low";
    const riskLabel = risk <= 20 ? "low risk" : risk <= 50 ? "moderate risk" : "higher risk";
    return `${tier} compatibility for ${provider.name} (${compat}/100 score, ${riskLabel}).`;
  }
}

export const providerCompatibilityEngine = new ProviderCompatibilityEngine();
