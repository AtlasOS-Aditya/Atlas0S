/**
 * Deployment Readiness — Core Types
 */

// ─── Questions ────────────────────────────────────────────────────────────────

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

// ─── Checklist ────────────────────────────────────────────────────────────────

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

// ─── Categories ───────────────────────────────────────────────────────────────

export interface ReadinessCategory {
  name:   string;
  label:  string;
  score:  number; // 0–100
  weight: number; // fraction of total score
  items:  ReadinessChecklistItem[];
}

// ─── Report ───────────────────────────────────────────────────────────────────

export interface ReadinessReport {
  id:           string;
  projectId:    string;
  overallScore: number; // 0–100
  categories:   ReadinessCategory[];
  blockers:     ReadinessChecklistItem[];   // severity=critical, status=fail
  warnings:     ReadinessChecklistItem[];   // severity=warning,  status=warning
  improvements: ReadinessChecklistItem[];   // severity=optional
  checklist:    ReadinessChecklistItem[];   // all items flat
  generatedAt:  string;
}

// ─── Deployment Summary ───────────────────────────────────────────────────────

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
  deploymentConfidence:    number; // 0–100
  readinessScore:          number; // 0–100
  generatedAt:             string;
}

// ─── Missing Info ─────────────────────────────────────────────────────────────

export interface MissingInfo {
  envVars:            boolean;
  secrets:            boolean;
  oauthConfig:        boolean;
  repositoryUrl:      boolean;
  customDomain:       boolean;
  databaseSelection:  boolean;
  hostingSelection:   boolean;
  aiProvider:         boolean;
}

// ─── Full Readiness Response ──────────────────────────────────────────────────

export interface DeploymentReadinessResult {
  report:      ReadinessReport;
  questions:   ReadinessQuestion[];
  summary:     DeploymentSummary;
  missingInfo: MissingInfo;
}
