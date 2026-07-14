/**
 * Frontend types for intelligence report — mirrors the backend IntelligenceReport.
 * Kept in sync manually; no codegen required.
 */

export type Confidence = "high" | "medium" | "low";

export interface DetectedItem {
  name: string;
  confidence: Confidence;
  evidence: string;
}

export interface DetectedLanguage {
  name: string;
  fileCount: number;
  percentage: number;
}

export interface ScanResult {
  fileCount: number;
  folderCount: number;
  totalSizeBytes: number;
  hiddenFiles: string[];
  configFiles: string[];
  lockFiles: string[];
  buildFiles: string[];
  fileTypeBreakdown: Record<string, number>;
}

export interface StackResult {
  frameworks: DetectedItem[];
  languages: DetectedLanguage[];
  packageManager: DetectedItem | null;
  databases: DetectedItem[];
  orms: DetectedItem[];
  auth: DetectedItem[];
  storage: DetectedItem[];
  aiProviders: DetectedItem[];
}

export interface BuildResult {
  buildCommand: string | null;
  startCommand: string | null;
  devCommand: string | null;
  installCommand: string | null;
  nodeVersion: string | null;
  packageManager: string | null;
}

export interface DependencyEntry {
  name: string;
  version: string;
}

export interface DependencyResult {
  production: DependencyEntry[];
  development: DependencyEntry[];
  total: number;
  hasLockFile: boolean;
}

export interface MonorepoResult {
  isMonorepo: boolean;
  tool: string | null;
  workspaces: string[];
  packages: string[];
  apps: string[];
  libs: string[];
}

export interface EnvironmentResult {
  required: string[];
  optional: string[];
  envExampleContent: string;
  hasEnvExample: boolean;
  hasEnvCommitted: boolean;
}

export type HealthGrade = "A" | "B" | "C" | "D" | "F";

export interface HealthResult {
  architectureScore: number;
  codeStructureScore: number;
  dependencyScore: number;
  securityScore: number;
  deploymentReadiness: number;
  overallScore: number;
  grade: HealthGrade;
}

export type IssueSeverity = "critical" | "warning" | "info";

export interface Issue {
  severity: IssueSeverity;
  title: string;
  description: string;
}

export interface Recommendation {
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
}

export type ProjectType =
  | "web-app"
  | "api"
  | "fullstack"
  | "monorepo"
  | "library"
  | "mobile"
  | "cli"
  | "unknown";

export interface IntelligenceReport {
  projectId: string;
  projectName: string;
  projectType: ProjectType;
  scan: ScanResult;
  stack: StackResult;
  build: BuildResult;
  dependencies: DependencyResult;
  monorepo: MonorepoResult;
  environment: EnvironmentResult;
  health: HealthResult;
  issues: Issue[];
  recommendations: Recommendation[];
  analyzedAt: string;
  analysisDurationMs: number;
}

export type IntelligenceStatus = "pending" | "running" | "completed" | "failed";

export interface IntelligenceRecord {
  id: string;
  projectId: string;
  status: IntelligenceStatus;
  report: IntelligenceReport | null;
  error: string | null;
  triggeredAt: string;
  startedAt: string | null;
  completedAt: string | null;
}
