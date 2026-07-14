import type { AIContext } from "../types";

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  completenessScore: number; // 0–100
}

/**
 * ContextValidator — validates AIContext completeness and correctness.
 * Computes a completeness score used by the Decision Engine for confidence weighting.
 */
export class ContextValidator {
  validate(context: Omit<AIContext, "isValid" | "validationErrors" | "completenessScore">): ValidationResult {
    const errors: string[] = [];
    let score = 0;
    const totalPoints = 10;

    // Required fields
    if (!context.projectId) errors.push("Missing projectId");
    if (!context.projectName) errors.push("Missing projectName");
    if (!context.projectType || context.projectType === "unknown") {
      errors.push("Project type could not be determined");
    }

    // Score completeness by presence of key data
    if (context.languages.length > 0) score += 1;
    if (context.frameworks.length > 0) score += 1;
    if (context.build.buildCommand || context.build.startCommand) score += 1;
    if (context.build.packageManager) score += 1;
    if (context.dependencies.total > 0) score += 1;
    if (context.dependencies.hasLockFile) score += 1;
    if (context.environment.required.length > 0 || context.environment.hasExampleFile) score += 1;
    if (context.health.overallScore > 0) score += 1;
    if (context.security.authProviders.length > 0 || context.databases.length > 0) score += 1;
    if (context.nodeCount !== null) score += 1; // has knowledge graph

    const completenessScore = Math.round((score / totalPoints) * 100);

    return {
      isValid: errors.length === 0,
      errors,
      completenessScore,
    };
  }
}

export const contextValidator = new ContextValidator();
