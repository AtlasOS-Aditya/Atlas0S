/**
 * Atlas OS — Framework Provider Interface
 *
 * Detects and describes project frameworks from source code.
 * Sprint 2+ implementations: Next.js detector, Vite detector, etc.
 */
import type { IProvider } from "./types";

export interface FrameworkInfo {
  id: string;
  name: string;
  version?: string;
  confidence: number; // 0.0 – 1.0
  buildCommand?: string;
  outputDir?: string;
  devCommand?: string;
  installCommand?: string;
}

export interface IFrameworkProvider extends IProvider {
  /** Detect all frameworks present at the given path */
  detect(projectPath: string): Promise<FrameworkInfo[]>;

  /** Return the highest-confidence framework at a path */
  primary(projectPath: string): Promise<FrameworkInfo | null>;

  /** List all framework IDs this provider can detect */
  supportedFrameworks(): string[];
}
