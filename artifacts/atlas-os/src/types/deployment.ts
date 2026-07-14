/**
 * Deployment Readiness — Frontend Types
 * Mirrors backend types/deployment.ts
 */

export type QuestionCategory =
  | "hosting"
  | "database"
  | "environment"
  | "authentication"
  | "repository"
  | "domain"
  | "ai_provider";

export type QuestionPriority = "critical" | "high" | "medium" | "low";

export interface ReadinessQuestion {
  id:               string;
  projectId:        string;
  reportId:         string;
  category:         QuestionCategory;
  question:         string;
  reason:           string;
  priority:         QuestionPriority;
  required:         boolean;
  suggestedDefault: string | null;
  exampleAnswer:    string;
  answered:         boolean;
  answer:           string | null;
  createdAt:        string;
  answeredAt?:      string | null;
}

export type ChecklistSeverity = "critical" | "warning" | "optional";
export type ChecklistStatus   = "pass" | "fail" | "warning";

export interface ReadinessChecklistItem {
  id:          string;
  label:       string;
  description: string;
  status:      ChecklistStatus;
  severity:    ChecklistSeverity;
  category:    string;
  action:      string | null;
}

export interface ReadinessCategory {
  name:   string;
  label:  string;
  score:  number;
  weight: number;
  items:  ReadinessChecklistItem[];
}

export interface ReadinessReport {
  id:           string;
  projectId:    string;
  overallScore: number;
  categories:   ReadinessCategory[];
  blockers:     ReadinessChecklistItem[];
  warnings:     ReadinessChecklistItem[];
  improvements: ReadinessChecklistItem[];
  checklist:    ReadinessChecklistItem[];
  generatedAt:  string;
}

export interface DeploymentSummary {
  id:                      string;
  projectId:               string;
  reportId:                string;
  detectedFrontend:        string | null;
  detectedBackend:         string | null;
  detectedDatabase:        string | null;
  detectedOrm:             string | null;
  detectedPackageManager:  string | null;
  recommendedHosting:      string | null;
  recommendedDatabase:     string | null;
  estimatedMonthlyCost:    string;
  estimatedDeploymentTime: string;
  deploymentConfidence:    number;
  readinessScore:          number;
  generatedAt:             string;
}

export interface MissingInfo {
  envVars:           boolean;
  secrets:           boolean;
  oauthConfig:       boolean;
  repositoryUrl:     boolean;
  customDomain:      boolean;
  databaseSelection: boolean;
  hostingSelection:  boolean;
  aiProvider:        boolean;
}

export interface DeploymentReadinessResult {
  report:      ReadinessReport;
  questions:   ReadinessQuestion[];
  summary:     DeploymentSummary;
  missingInfo: MissingInfo;
}

// ─── UI helpers ───────────────────────────────────────────────────────────────

export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  hosting:        "Hosting",
  database:       "Database",
  environment:    "Environment",
  authentication: "Authentication",
  repository:     "Repository",
  domain:         "Domain",
  ai_provider:    "AI Provider",
};

export const PRIORITY_COLORS: Record<QuestionPriority, string> = {
  critical: "text-red-400 bg-red-400/10 border-red-400/20",
  high:     "text-orange-400 bg-orange-400/10 border-orange-400/20",
  medium:   "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  low:      "text-zinc-400 bg-zinc-400/10 border-zinc-400/20",
};

export const SEVERITY_COLORS: Record<ChecklistSeverity, string> = {
  critical: "text-red-400",
  warning:  "text-yellow-400",
  optional: "text-zinc-400",
};
