// ─── Provider Intelligence — Frontend Types ───────────────────────────────────
// Mirrors artifacts/api-server/src/provider-engine/types.ts

export type ProviderType =
  | "hosting" | "database" | "storage" | "auth" | "ai"
  | "git" | "container" | "cdn" | "monitoring" | "email" | "queue" | "cache";

export type ProviderStatus = "active" | "beta" | "deprecated" | "sunset";
export type ProviderTier   = "free" | "starter" | "pro" | "enterprise";
export type ScalingModel   = "serverless" | "container" | "vm" | "edge" | "managed" | "self-hosted" | "hybrid";

export interface PricingTier {
  tier:         ProviderTier;
  monthlyCost:  number | "usage-based" | "custom";
  features:     string[];
  limits:       Record<string, string | number>;
}

export interface ProviderPricing {
  currency:    string;
  tiers:       PricingTier[];
  freeTier:    boolean;
  usageBased:  boolean;
  notes:       string;
}

export interface Provider {
  id:                   string;
  slug:                 string;
  type:                 ProviderType;
  name:                 string;
  description:          string;
  website:              string;
  status:               ProviderStatus;
  logoUrl:              string;
  tags:                 string[];
  supportedFrameworks:  string[];
  supportedLanguages:   string[];
  supportedDatabases:   string[];
  regions:              string[];
  scalingModel:         ScalingModel;
  envVarPatterns:       string[];
  secretsSupport:       string;
  freeTierAvailable:    boolean;
  storageGb?:           number;
  bandwidthGb?:         number;
  buildMinutes?:        number;
  memoryMb?:            number;
  cpuCores?:            number;
  execTimeoutSec?:      number;
  requestTimeoutSec?:   number;
  customDomainsSupport: boolean;
  sslSupport:           boolean;
  monitoringBuiltin:    boolean;
  knownLimitations:     string[];
  knownAdvantages:      string[];
  pricing:              ProviderPricing;
  version:              number;
}

export interface ProviderCapability {
  id:         string;
  providerId: string;
  name:       string;
  category:   string;
  value:      string;
  unit:       string;
  tier:       ProviderTier;
  notes:      string;
}

export interface CompatibilityFactor {
  dimension: string;
  score:     number;
  weight:    number;
  reason:    string;
  impact:    "positive" | "negative" | "neutral";
}

export interface CompatibilityScore {
  providerId:           string;
  providerName:         string;
  providerType:         ProviderType;
  compatibilityScore:   number;
  deploymentConfidence: number;
  riskScore:            number;
  recommendationScore:  number;
  factors:              CompatibilityFactor[];
  summary:              string;
}

export interface ComparisonDimension {
  name:        string;
  weights:     Record<string, number>;
  winner:      string;
  explanation: string;
}

export interface ComparisonResult {
  providers:             Provider[];
  dimensions:            ComparisonDimension[];
  pros:                  Record<string, string[]>;
  cons:                  Record<string, string[]>;
  tradeoffs:             string[];
  estimatedCost:         Record<string, string>;
  recommendation:        string;
  recommendationReason:  string;
  overallScores:         Record<string, number>;
}

export interface ProviderRanking {
  providerId:   string;
  providerName: string;
  score:        number;
  reasoning:    string;
  strengths:    string[];
  weaknesses:   string[];
}

export interface RecommendationResult {
  providerType: ProviderType;
  projectId?:   string;
  rankings:     ProviderRanking[];
  topPick:      Provider;
  reasoning:    string;
}

export interface ProviderStats {
  total:       number;
  byType:      Record<string, number>;
  withFreeTier: number;
  types:       ProviderType[];
  plugins:     number;
}

export type ProviderBudget = "free" | "low" | "medium" | "high" | "enterprise";

export interface ProjectProfile {
  projectId?:  string;
  frameworks:  string[];
  languages:   string[];
  databases:   string[];
  hasAuth:     boolean;
  hasStorage:  boolean;
  hasAI:       boolean;
  hasQueue:    boolean;
  hasCache:    boolean;
  teamSize?:   number;
  budget?:     ProviderBudget;
  region?:     string;
}

// ─── UI helpers ───────────────────────────────────────────────────────────────

export const PROVIDER_TYPE_LABELS: Record<ProviderType, string> = {
  hosting:    "Hosting",
  database:   "Database",
  storage:    "Storage",
  auth:       "Auth",
  ai:         "AI",
  git:        "Git",
  container:  "Container",
  cdn:        "CDN",
  monitoring: "Monitoring",
  email:      "Email",
  queue:      "Queue",
  cache:      "Cache",
};

export const PROVIDER_TYPE_ICONS: Record<ProviderType, string> = {
  hosting:    "🌐",
  database:   "🗄️",
  storage:    "📦",
  auth:       "🔐",
  ai:         "🤖",
  git:        "📌",
  container:  "🐳",
  cdn:        "⚡",
  monitoring: "📊",
  email:      "✉️",
  queue:      "📬",
  cache:      "⚡",
};

export const STATUS_COLORS: Record<ProviderStatus, string> = {
  active:     "text-emerald-400",
  beta:       "text-yellow-400",
  deprecated: "text-orange-400",
  sunset:     "text-red-400",
};

export const SCALING_LABELS: Record<ScalingModel, string> = {
  serverless:   "Serverless",
  container:    "Container",
  vm:           "Virtual Machine",
  edge:         "Edge",
  managed:      "Managed",
  "self-hosted":"Self-hosted",
  hybrid:       "Hybrid",
};
