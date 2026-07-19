// ─── Provider Recommendation ──────────────────────────────────────────────────

export type ProviderRole =
  | "frontend"
  | "backend"
  | "database"
  | "storage"
  | "authentication"
  | "ai_provider";

export interface AlternativeProvider {
  name: string;
  reason: string;
  estimatedMonthlyCost: string;
}

export interface ProviderRecommendation {
  role: ProviderRole;
  providerName: string;
  reason: string;
  compatibilityScore: number;
  confidenceScore: number;
  estimatedMonthlyCost: string;
  estimatedBuildTime: string;
  estimatedDeploymentTime: string;
  alternatives: AlternativeProvider[];
  pros: string[];
  cons: string[];
  tradeOffs: string[];
}

// ─── Deployment Steps ─────────────────────────────────────────────────────────

export type StepCategory =
  | "database"
  | "repository"
  | "environment"
  | "backend"
  | "frontend"
  | "verification"
  | "configuration"
  | "authentication"
  | "domain";

export interface DeploymentStep {
  order: number;
  title: string;
  description: string;
  category: StepCategory;
  estimatedTime: string;
  required: boolean;
  dependsOn: number[];
}

// ─── Environment Variables ────────────────────────────────────────────────────

export interface EnvVarItem {
  name: string;
  description: string;
  category: "required" | "optional";
  detected: boolean;
  missing: boolean;
  sensitive: boolean;
  provider?: string;
}

// ─── Cost Estimate ────────────────────────────────────────────────────────────

export interface CostBreakdownItem {
  service: string;
  provider: string;
  monthlyMin: string;
  monthlyMax: string;
  freeTier: boolean;
  freeTierLimit?: string;
}

export interface CostEstimate {
  totalMonthlyMin: string;
  totalMonthlyMax: string;
  freeTierEligible: boolean;
  freeTierDescription: string;
  breakdown: CostBreakdownItem[];
  scalingLimits: string[];
}

// ─── Risk ─────────────────────────────────────────────────────────────────────

export type RiskCategory = "deployment" | "configuration" | "security" | "dependency" | "service";
export type RiskSeverity = "critical" | "high" | "medium" | "low";

export interface RiskItem {
  category: RiskCategory;
  severity: RiskSeverity;
  title: string;
  description: string;
  mitigation: string;
}

// ─── Project Summary ──────────────────────────────────────────────────────────

export interface ProjectSummary {
  name: string;
  detectedFrameworks: string[];
  frontend: string | null;
  backend: string | null;
  database: string | null;
  orm: string | null;
  packageManager: string;
  envVarsDetected: string[];
  missingSecrets: string[];
  readinessScore: number;
  readinessStatus: "ready" | "almost" | "not-ready";
}

// ─── Deployment Plan ──────────────────────────────────────────────────────────

export interface DeploymentPlan {
  id: string;
  projectId: string;
  status: "draft" | "ready" | "exported";
  overallConfidence: number;
  readinessScore: number;
  projectSummary: ProjectSummary;
  recommendations: ProviderRecommendation[];
  steps: DeploymentStep[];
  envVars: EnvVarItem[];
  costEstimate: CostEstimate;
  risks: RiskItem[];
  generatedAt: string;
  updatedAt: string;
}

export interface DeploymentPlanHistoryItem {
  id: string;
  projectId: string;
  planId: string;
  action: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

// ─── M-012A.1 Structured Deployment Plan ─────────────────────────────────────

export type DetectedOrUnknown = string | "UNKNOWN";

export interface StructuredFrontend {
  framework: DetectedOrUnknown;
  packageManager: DetectedOrUnknown;
  buildCommand: DetectedOrUnknown;
  outputDirectory: DetectedOrUnknown;
}

export interface StructuredBackend {
  runtime: DetectedOrUnknown;
  framework: DetectedOrUnknown;
  startCommand: DetectedOrUnknown;
  port: DetectedOrUnknown;
}

export interface StructuredDatabase {
  provider: DetectedOrUnknown;
  orm: DetectedOrUnknown;
  migrationTool: DetectedOrUnknown;
}

export interface StructuredEnvironment {
  detected: string[];
  missing: string[];
}

export interface StructuredSequenceStep {
  order: number;
  title: string;
}

export interface StructuredProviderOption {
  recommended: string;
  alternatives: string[];
  reason: string;
}

export interface StructuredProviderRecommendations {
  frontend: StructuredProviderOption;
  backend: StructuredProviderOption;
  database: StructuredProviderOption | null;
}

export interface StructuredSummary {
  projectType: string;
  frontend: string;
  backend: string;
  database: string;
  packageManager: string;
  deploymentTargets: {
    frontend: string;
    backend: string;
    database: string | null;
  };
}

export interface StructuredMissingField {
  field: string;
  reason: string;
}

export interface StructuredDeploymentPlan {
  id: string;
  projectId: string;
  project: {
    name: string;
    type: string;
    packageManager: DetectedOrUnknown;
  };
  frontend: StructuredFrontend;
  backend: StructuredBackend;
  database: StructuredDatabase;
  environment: StructuredEnvironment;
  deploymentSequence: StructuredSequenceStep[];
  providerRecommendations: StructuredProviderRecommendations;
  confidence: number;
  /** Fields that could not be detected, with human-readable reasons and fix suggestions */
  missingFields: StructuredMissingField[];
  summary: StructuredSummary;
  generatedAt: string;
}

// ─── M-012A.3 Smart Questions ─────────────────────────────────────────────────

export type SmartQuestionCategory =
  | "env_vars"
  | "build_config"
  | "database"
  | "provider_selection";

export type SmartQuestionValidationType = "text" | "password" | "number" | "select";

export interface SmartQuestion {
  id: string;
  category: SmartQuestionCategory;
  title: string;
  description: string;
  required: boolean;
  suggestedValue: string | null;
  validationType: SmartQuestionValidationType;
  selectOptions?: string[];
}

export const SMART_QUESTION_CATEGORY_LABELS: Record<SmartQuestionCategory, string> = {
  env_vars:          "Environment Variables",
  build_config:      "Build Configuration",
  database:          "Database",
  provider_selection: "Provider Selection",
};

// ─── M-012A.4 Deployment Payload ──────────────────────────────────────────────

export type DeploymentPayloadStatus = "READY" | "INCOMPLETE";

export interface DeploymentPayload {
  status: DeploymentPayloadStatus;
  missingRequirements: string[];
  project: {
    name: string;
    type: string;
    packageManager: string;
  };
  frontend: {
    framework: string;
    provider: string;
    buildCommand: string;
    outputDirectory: string;
  };
  backend: {
    runtime: string;
    framework: string;
    provider: string;
    startCommand: string;
    port: string;
  };
  database: {
    provider: string;
    orm: string;
    migrationTool: string;
  };
  environment: Record<string, string>;
  deploymentOrder: string[];
  metadata: {
    generatedAt: string;
    payloadVersion: string;
    confidence: number;
    projectId: string;
  };
}

// ─── UI Helpers ───────────────────────────────────────────────────────────────

export const ROLE_LABELS: Record<ProviderRole, string> = {
  frontend: "Frontend",
  backend: "Backend",
  database: "Database",
  storage: "Storage",
  authentication: "Authentication",
  ai_provider: "AI Provider",
};

export const ROLE_COLORS: Record<ProviderRole, string> = {
  frontend: "text-blue-400",
  backend: "text-green-400",
  database: "text-purple-400",
  storage: "text-yellow-400",
  authentication: "text-pink-400",
  ai_provider: "text-cyan-400",
};

export const ROLE_BG: Record<ProviderRole, string> = {
  frontend: "bg-blue-400/10 border-blue-400/20",
  backend: "bg-green-400/10 border-green-400/20",
  database: "bg-purple-400/10 border-purple-400/20",
  storage: "bg-yellow-400/10 border-yellow-400/20",
  authentication: "bg-pink-400/10 border-pink-400/20",
  ai_provider: "bg-cyan-400/10 border-cyan-400/20",
};

export const SEVERITY_COLORS: Record<RiskSeverity, string> = {
  critical: "text-red-400",
  high: "text-orange-400",
  medium: "text-yellow-400",
  low: "text-green-400",
};

export const SEVERITY_BG: Record<RiskSeverity, string> = {
  critical: "bg-red-400/10 border-red-400/20",
  high: "bg-orange-400/10 border-orange-400/20",
  medium: "bg-yellow-400/10 border-yellow-400/20",
  low: "bg-green-400/10 border-green-400/20",
};

export const STEP_CATEGORY_COLORS: Record<StepCategory, string> = {
  database: "text-purple-400",
  repository: "text-blue-400",
  environment: "text-yellow-400",
  backend: "text-green-400",
  frontend: "text-blue-300",
  verification: "text-cyan-400",
  configuration: "text-orange-400",
  authentication: "text-pink-400",
  domain: "text-indigo-400",
};
