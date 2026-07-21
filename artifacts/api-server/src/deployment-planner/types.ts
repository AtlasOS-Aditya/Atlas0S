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
  compatibilityScore: number; // 0–100
  confidenceScore: number; // 0–100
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

export type EnvVarCategory = "required" | "optional";

export interface EnvVarItem {
  name: string;
  description: string;
  category: EnvVarCategory;
  detected: boolean;
  missing: boolean;
  sensitive: boolean;
  provider?: string;
  /** True for vars the host platform injects automatically — user never needs to supply them */
  autoProvided?: boolean;
}

// ─── Cost Estimator ───────────────────────────────────────────────────────────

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

// ─── Risk Analyzer ────────────────────────────────────────────────────────────

export type RiskCategory =
  | "deployment"
  | "configuration"
  | "security"
  | "dependency"
  | "service";

export type RiskSeverity = "critical" | "high" | "medium" | "low";

export interface RiskItem {
  category: RiskCategory;
  severity: RiskSeverity;
  title: string;
  description: string;
  mitigation: string;
}

// ─── Project Summary ──────────────────────────────────────────────────────────

export type ReadinessStatus = "ready" | "almost" | "not-ready";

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
  readinessStatus: ReadinessStatus;
}

// ─── Deployment Plan ──────────────────────────────────────────────────────────

export type PlanStatus = "draft" | "ready" | "exported";

export interface DeploymentPlan {
  id: string;
  projectId: string;
  status: PlanStatus;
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

// ─── History ──────────────────────────────────────────────────────────────────

export interface DeploymentPlanHistoryItem {
  id: string;
  projectId: string;
  planId: string;
  action: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

// ─── Answer Map (from M8 smart questions) ────────────────────────────────────

export type AnswerMap = Record<string, string>;

// ─── M-012A.1 Structured Deployment Plan ─────────────────────────────────────
// A focused domain model derived from existing analysis — never invents values;
// uses "UNKNOWN" for any field that cannot be detected from the project.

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
  /** Fields that are UNKNOWN with human-readable explanations of why */
  missingFields: StructuredMissingField[];
  summary: StructuredSummary;
  generatedAt: string;
}
