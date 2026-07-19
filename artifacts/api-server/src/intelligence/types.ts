/**
 * Atlas OS — Project Intelligence Types
 *
 * These types define the shape of the intelligence report generated
 * when a ZIP is analysed. The report is stored as a JSON blob in
 * the project_intelligence table.
 */

// ─── Detection primitives ─────────────────────────────────────────────────────

export type Confidence = "high" | "medium" | "low";

export interface DetectedItem {
  name: string;
  confidence: Confidence;
  /** Which file/dependency triggered detection */
  evidence: string;
}

export interface DetectedLanguage {
  name: string;
  fileCount: number;
  percentage: number;
}

// ─── Scan result ──────────────────────────────────────────────────────────────

export interface ScanResult {
  fileCount: number;
  folderCount: number;
  totalSizeBytes: number;
  hiddenFiles: string[];
  configFiles: string[];
  lockFiles: string[];
  buildFiles: string[];
  /** extension → count */
  fileTypeBreakdown: Record<string, number>;
}

// ─── Stack ────────────────────────────────────────────────────────────────────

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

// ─── Build ────────────────────────────────────────────────────────────────────

export interface BuildResult {
  buildCommand: string | null;
  startCommand: string | null;
  devCommand: string | null;
  installCommand: string | null;
  nodeVersion: string | null;
  packageManager: string | null;
  /** Inferred output/dist directory (e.g. "dist", ".next", "build") */
  outputDirectory: string | null;
}

// ─── Dependencies ─────────────────────────────────────────────────────────────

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

// ─── Monorepo ─────────────────────────────────────────────────────────────────

export interface MonorepoResult {
  isMonorepo: boolean;
  tool: string | null;
  workspaces: string[];
  packages: string[];
  apps: string[];
  libs: string[];
  /** Package name of the most likely deployable frontend app, or null */
  primaryApp: string | null;
}

// ─── Environment ──────────────────────────────────────────────────────────────

export interface EnvironmentResult {
  required: string[];
  optional: string[];
  envExampleContent: string;
  hasEnvExample: boolean;
  hasEnvCommitted: boolean;
}

// ─── Health ───────────────────────────────────────────────────────────────────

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

// ─── Issues & recommendations ─────────────────────────────────────────────────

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

// ─── Full report ──────────────────────────────────────────────────────────────

/** Mirrors the DB enum for convenience inside the service */
export type ProjectIntelligenceStatus = "pending" | "running" | "completed" | "failed";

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
  /** Duration of the analysis in milliseconds */
  analysisDurationMs: number;
}

// ─── Detection context (shared by all detectors) ─────────────────────────────

export interface PackageJsonContent {
  name?: string;
  version?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  engines?: { node?: string; npm?: string };
  workspaces?: string[] | { packages: string[] };
  private?: boolean;
}

export interface DetectionContext {
  /** All files indexed in the DB for this project */
  files: Array<{
    path: string;
    name: string;
    extension: string | null;
    isDirectory: boolean;
    sizeBytes: number;
    depth: number;
  }>;
  /** Quick lookup by path */
  filePaths: Set<string>;
  /** Quick lookup by filename */
  fileNames: Set<string>;
  /** extension (with dot) → file count */
  extensions: Map<string, number>;
  /** Normalised path → raw UTF-8 content (key files only) */
  contentMap: Map<string, string>;
  /** All package.json files found, root first */
  packageJsons: PackageJsonContent[];
  /** Root package.json (shallowest) or null */
  rootPackageJson: PackageJsonContent | null;
  /** All dependency names across all package.json files */
  allDependencyNames: Set<string>;
}
