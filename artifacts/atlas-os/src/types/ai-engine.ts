// Mirror of backend types — keep in sync

export type DecisionType =
  | "deployment" | "hosting" | "database" | "security"
  | "architecture" | "cost" | "performance" | "scalability"
  | "monitoring" | "migration";

export type DecisionStatus = "confident" | "uncertain" | "insufficient_data";
export type RecommendationPriority = "critical" | "high" | "medium" | "low";
export type ImpactLevel = "high" | "medium" | "low";
export type EffortLevel = "low" | "medium" | "high" | "very_high";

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

export interface AIContext {
  id: string;
  projectId: string;
  projectName: string;
  version: number;
  builtAt: string;
  intelligenceId: string | null;
  graphId: string | null;
  projectType: string;
  languages: Array<{ name: string; percentage: number; fileCount: number }>;
  frameworks: AIContextFramework[];
  databases: AIContextDatabase[];
  dependencies: { production: Array<{ name: string; version: string; type: string }>; development: Array<{ name: string; version: string; type: string }>; total: number; hasLockFile: boolean };
  environment: { required: string[]; optional: string[]; hasDocumentation: boolean; hasExampleFile: boolean; committedSecrets: boolean };
  build: { buildCommand: string | null; startCommand: string | null; devCommand: string | null; installCommand: string | null; nodeVersion: string | null; packageManager: string | null };
  security: { hasAuthProvider: boolean; authProviders: string[]; hasEnvSecrets: boolean; secretsInCode: boolean; dependencyCount: number; devDependencyCount: number };
  architecture: { projectType: string; isMonorepo: boolean; hasDocker: boolean; configFiles: string[]; buildFiles: string[]; lockFiles: string[] };
  health: { overallScore: number; grade: string; architectureScore: number; codeStructureScore: number; dependencyScore: number; securityScore: number; deploymentReadiness: number };
  services: { storage: string[]; aiProviders: string[]; hasStorage: boolean; hasAIProviders: boolean };
  nodeCount: number | null;
  relationshipCount: number | null;
  issues: Array<{ severity: string; title: string; description: string }>;
  isValid: boolean;
  validationErrors: string[];
  completenessScore: number;
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  reason: string;
  confidenceScore: number;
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

export interface RuleEngineResult {
  decisionType: DecisionType;
  matchedRules: Array<{ rule: { name: string; description: string; priority: string; weight: number }; matched: boolean; matchedConditions: number; totalConditions: number; contribution: number }>;
  totalRules: number;
  confidence: number;
  signals: string[];
}

export interface Decision {
  id: string;
  projectId: string;
  contextId: string;
  decisionType: DecisionType;
  status: DecisionStatus;
  confidence: number;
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

export interface AIContextStatus {
  status: "none" | "building" | "ready" | "failed";
  version?: number;
  builtAt?: string;
  completedAt?: string;
  error?: string | null;
}
