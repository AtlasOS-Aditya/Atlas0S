/**
 * Atlas OS — AI Engine Types
 *
 * Provider-agnostic types for Context, Rules, Decisions, Recommendations,
 * and Explanations. Future AI providers enrich — never replace — these types.
 */

// ─── Context ──────────────────────────────────────────────────────────────────

export interface AIContextFramework {
  name: string;
  confidence: "high" | "medium" | "low";
  category: "frontend" | "backend" | "fullstack" | "mobile" | "other";
  evidence: string;
}

export interface AIContextDatabase {
  name: string;
  confidence: "high" | "medium" | "low";
  hasORM: boolean;
  ormName?: string;
}

export interface AIContextDependency {
  name: string;
  version: string;
  type: "production" | "development";
}

export interface AIContextEnvironment {
  required: string[];
  optional: string[];
  hasDocumentation: boolean;
  hasExampleFile: boolean;
  committedSecrets: boolean;
}

export interface AIContextBuild {
  buildCommand: string | null;
  startCommand: string | null;
  devCommand: string | null;
  installCommand: string | null;
  nodeVersion: string | null;
  packageManager: string | null;
  /** Detected output directory (e.g. "dist", ".next", "build") */
  outputDirectory: string | null;
}

export interface AIContextSecurity {
  hasAuthProvider: boolean;
  authProviders: string[];
  hasEnvSecrets: boolean;
  secretsInCode: boolean;
  dependencyCount: number;
  devDependencyCount: number;
}

export interface AIContextArchitecture {
  projectType: string;
  isMonorepo: boolean;
  /** Detected monorepo tool, e.g. "pnpm Workspace", "Turborepo", "Nx" */
  monorepoTool: string | null;
  /** Primary app directory within a monorepo (e.g. "apps/web") */
  primaryApp: string | null;
  hasDocker: boolean;
  configFiles: string[];
  buildFiles: string[];
  lockFiles: string[];
}

export interface AIContextHealthMetrics {
  overallScore: number;
  grade: string;
  architectureScore: number;
  codeStructureScore: number;
  dependencyScore: number;
  securityScore: number;
  deploymentReadiness: number;
}

export interface AIContextServices {
  storage: string[];
  aiProviders: string[];
  hasStorage: boolean;
  hasAIProviders: boolean;
}

/** The normalized AI Context object — provider-agnostic */
export interface AIContext {
  id: string;
  projectId: string;
  projectName: string;
  version: number;
  builtAt: string;

  /** Source record IDs */
  intelligenceId: string | null;
  graphId: string | null;

  /** Core intelligence */
  projectType: string;
  languages: Array<{ name: string; percentage: number; fileCount: number }>;
  frameworks: AIContextFramework[];
  databases: AIContextDatabase[];
  dependencies: {
    production: AIContextDependency[];
    development: AIContextDependency[];
    total: number;
    hasLockFile: boolean;
  };
  environment: AIContextEnvironment;
  build: AIContextBuild;
  security: AIContextSecurity;
  architecture: AIContextArchitecture;
  health: AIContextHealthMetrics;
  services: AIContextServices;

  /** Graph-derived (may be null if no graph built yet) */
  nodeCount: number | null;
  relationshipCount: number | null;

  /** Raw issues from intelligence */
  issues: Array<{ severity: string; title: string; description: string }>;

  /**
   * Normalised titles of recommendations already stored on the intelligence
   * report (from health-scorer). Used by recommendation-engine to skip
   * templates that duplicate advice the user has already seen.
   */
  existingRecommendationTitles: string[];

  /** Validation result */
  isValid: boolean;
  validationErrors: string[];
  completenessScore: number; // 0-100
}

// ─── Rules ────────────────────────────────────────────────────────────────────

export type DecisionType =
  | "deployment"
  | "hosting"
  | "database"
  | "security"
  | "architecture"
  | "cost"
  | "performance"
  | "scalability"
  | "monitoring"
  | "migration";

export type RulePriority = "critical" | "high" | "medium" | "low";

export type RuleConditionOperator =
  | "equals"
  | "not_equals"
  | "greater_than"
  | "less_than"
  | "contains"
  | "not_contains"
  | "exists"
  | "not_exists"
  | "in"
  | "not_in";

export interface RuleCondition {
  /** Dot-path into AIContext, e.g. "health.deploymentReadiness" */
  field: string;
  operator: RuleConditionOperator;
  value?: unknown;
}

export interface Rule {
  id: string;
  name: string;
  description: string;
  decisionType: DecisionType;
  priority: RulePriority;
  /** 0–1; higher weight = stronger influence on confidence */
  weight: number;
  conditions: RuleCondition[];
  /** All conditions must match (AND), or any (OR) */
  conditionMode: "all" | "any";
  /** Tags for grouping and filtering */
  tags: string[];
  /** Can be overridden by AI provider enrichment */
  allowOverride: boolean;
}

export interface RuleMatch {
  rule: Rule;
  matched: boolean;
  matchedConditions: number;
  totalConditions: number;
  contribution: number; // weighted contribution to confidence
}

export interface RuleEngineResult {
  decisionType: DecisionType;
  matchedRules: RuleMatch[];
  totalRules: number;
  confidence: number; // 0–1
  signals: string[]; // human-readable matched rule names
}

// ─── Decisions ────────────────────────────────────────────────────────────────

export type DecisionStatus = "confident" | "uncertain" | "insufficient_data";
export type RecommendationPriority = "critical" | "high" | "medium" | "low";
export type ImpactLevel = "high" | "medium" | "low";
export type EffortLevel = "low" | "medium" | "high" | "very_high";

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  reason: string;
  confidenceScore: number; // 0–1
  priority: RecommendationPriority;
  impact: ImpactLevel;
  estimatedEffort: EffortLevel;
  decisionType: DecisionType;
  tags: string[];
}

export interface Tradeoff {
  pro: string;
  con: string;
}

export interface Alternative {
  title: string;
  description: string;
  tradeoffs: string[];
}

export interface Explanation {
  why: string;
  how: string;
  tradeoffs: Tradeoff[];
  risks: string[];
  alternatives: Alternative[];
}

export interface Decision {
  id: string;
  projectId: string;
  contextId: string;
  decisionType: DecisionType;
  status: DecisionStatus;
  confidence: number; // 0–1
  summary: string;
  recommendations: Recommendation[];
  explanation: Explanation;
  ruleEngineResult: RuleEngineResult;
  generatedAt: string;
}

export interface DecisionResult {
  decisions: Decision[];
  overallConfidence: number;
  totalRecommendations: number;
  criticalCount: number;
  highCount: number;
  generatedAt: string;
}

// ─── Context status (API response) ────────────────────────────────────────────

export interface AIContextStatus {
  status: "none" | "building" | "ready" | "failed";
  version?: number;
  builtAt?: string;
  completedAt?: string;
  error?: string | null;
}
