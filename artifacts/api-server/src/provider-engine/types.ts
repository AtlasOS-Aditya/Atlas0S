// ──────────────────────────────────────────────────────────────────────────────
// Provider Intelligence Engine — Core Types
// ──────────────────────────────────────────────────────────────────────────────

// ─── Enums ────────────────────────────────────────────────────────────────────

export type ProviderType =
  | "hosting"
  | "database"
  | "storage"
  | "auth"
  | "ai"
  | "git"
  | "container"
  | "cdn"
  | "monitoring"
  | "email"
  | "queue"
  | "cache";

export type ProviderStatus = "active" | "beta" | "deprecated" | "sunset";

export type ProviderTier = "free" | "starter" | "pro" | "enterprise";

export type ScalingModel =
  | "serverless"
  | "container"
  | "vm"
  | "edge"
  | "managed"
  | "self-hosted"
  | "hybrid";

// ─── Pricing Model ────────────────────────────────────────────────────────────

export interface PricingTier {
  readonly tier: ProviderTier;
  readonly monthlyCost: number | "usage-based" | "custom";
  readonly features: string[];
  readonly limits: Record<string, string | number>;
}

export interface ProviderPricing {
  readonly currency: string;
  readonly tiers: PricingTier[];
  readonly freeTier: boolean;
  readonly usageBased: boolean;
  readonly notes: string;
}

// ─── Provider Metadata ────────────────────────────────────────────────────────

export interface ProviderMetadata {
  readonly id: string;
  readonly slug: string;
  readonly type: ProviderType;
  readonly name: string;
  readonly description: string;
  readonly website: string;
  readonly status: ProviderStatus;
  readonly logoUrl: string;
  readonly tags: string[];

  // Compatibility
  readonly supportedFrameworks: string[];
  readonly supportedLanguages: string[];
  readonly supportedDatabases: string[];
  readonly regions: string[];

  // Architecture
  readonly scalingModel: ScalingModel;
  readonly envVarPatterns: string[];     // env var prefix conventions e.g. "DATABASE_URL"
  readonly secretsSupport: string;

  // Limits
  readonly freeTierAvailable: boolean;
  readonly storageGb?: number;
  readonly bandwidthGb?: number;
  readonly buildMinutes?: number;
  readonly memoryMb?: number;
  readonly cpuCores?: number;
  readonly execTimeoutSec?: number;
  readonly requestTimeoutSec?: number;

  // Features
  readonly customDomainsSupport: boolean;
  readonly sslSupport: boolean;
  readonly monitoringBuiltin: boolean;

  // Intelligence
  readonly knownLimitations: string[];
  readonly knownAdvantages: string[];
  readonly pricing: ProviderPricing;

  // Engine
  readonly version: number;
}

// ─── Capability ───────────────────────────────────────────────────────────────

export interface ProviderCapabilityData {
  readonly id: string;
  readonly providerId: string;
  readonly name: string;
  readonly category: string;
  readonly value: string;
  readonly unit: string;
  readonly tier: ProviderTier;
  readonly notes: string;
}

// ─── Compatibility ────────────────────────────────────────────────────────────

export interface CompatibilityFactor {
  readonly dimension: string;
  readonly score: number;        // 0–1
  readonly weight: number;       // 0–1
  readonly reason: string;
  readonly impact: "positive" | "negative" | "neutral";
}

export interface CompatibilityScore {
  readonly providerId: string;
  readonly providerName: string;
  readonly providerType: ProviderType;
  readonly compatibilityScore: number;    // 0–100
  readonly deploymentConfidence: number;  // 0–100
  readonly riskScore: number;             // 0–100 (lower = safer)
  readonly recommendationScore: number;   // 0–100
  readonly factors: CompatibilityFactor[];
  readonly summary: string;
}

// ─── Comparison ───────────────────────────────────────────────────────────────

export interface ComparisonDimension {
  readonly name: string;
  readonly weights: Record<string, number>;  // providerId → score
  readonly winner: string;                   // providerId
  readonly explanation: string;
}

export interface ProviderComparisonResult {
  readonly providers: ProviderMetadata[];
  readonly dimensions: ComparisonDimension[];
  readonly pros: Record<string, string[]>;   // providerId → pros
  readonly cons: Record<string, string[]>;   // providerId → cons
  readonly tradeoffs: string[];
  readonly estimatedCost: Record<string, string>; // providerId → cost description
  readonly recommendation: string;           // providerId
  readonly recommendationReason: string;
  readonly overallScores: Record<string, number>; // providerId → 0–100
}

// ─── Recommendation ───────────────────────────────────────────────────────────

export interface ProviderRanking {
  readonly providerId: string;
  readonly providerName: string;
  readonly score: number;
  readonly reasoning: string;
  readonly strengths: string[];
  readonly weaknesses: string[];
}

export interface ProviderRecommendationResult {
  readonly providerType: ProviderType;
  readonly projectId?: string;
  readonly rankings: ProviderRanking[];
  readonly topPick: ProviderMetadata;
  readonly reasoning: string;
}

// ─── Discovery ────────────────────────────────────────────────────────────────

export interface ProjectProfile {
  readonly projectId?: string;
  readonly frameworks: string[];
  readonly languages: string[];
  readonly databases: string[];
  readonly hasAuth: boolean;
  readonly hasStorage: boolean;
  readonly hasAI: boolean;
  readonly hasQueue: boolean;
  readonly hasCache: boolean;
  readonly teamSize?: number;
  readonly budget?: "free" | "low" | "medium" | "high" | "enterprise";
  readonly region?: string;
}

// ─── Health ───────────────────────────────────────────────────────────────────

export interface ProviderHealthStatus {
  readonly providerId: string;
  readonly providerName: string;
  readonly status: "healthy" | "degraded" | "down" | "unknown";
  readonly message: string;
  readonly checkedAt: Date;
}

// ─── Plugin ───────────────────────────────────────────────────────────────────

export interface ProviderPlugin {
  readonly providerId: string;
  readonly version: string;
  enrich(metadata: ProviderMetadata): Promise<Partial<ProviderMetadata>>;
  checkHealth?(): Promise<ProviderHealthStatus>;
}

// ─── Engine Options ───────────────────────────────────────────────────────────

export interface CompatibilityEngineOptions {
  readonly frameworkWeight: number;
  readonly languageWeight: number;
  readonly regionWeight: number;
  readonly pricingWeight: number;
  readonly limitWeight: number;
}

export const DEFAULT_COMPATIBILITY_WEIGHTS: CompatibilityEngineOptions = {
  frameworkWeight: 0.30,
  languageWeight:  0.20,
  regionWeight:    0.15,
  pricingWeight:   0.20,
  limitWeight:     0.15,
};
