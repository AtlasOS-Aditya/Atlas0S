/**
 * QuestionGenerator
 *
 * Generates only the questions that are needed based on missing information.
 * Never generates questions about information that is already known.
 */
import { v4 as uuidv4 } from "uuid";
import type { AIContext } from "../ai-engine/types";
import type { ReadinessQuestion, QuestionCategory, QuestionPriority } from "./types";

interface ExistingAnswer {
  category: string;
  answered: boolean;
  answer:   string | null;
}

function q(
  projectId: string,
  reportId:  string,
  category:  QuestionCategory,
  priority:  QuestionPriority,
  required:  boolean,
  question:  string,
  reason:    string,
  exampleAnswer:    string,
  suggestedDefault: string | null = null,
): ReadinessQuestion {
  return {
    id: uuidv4(),
    projectId,
    reportId,
    category,
    question,
    reason,
    priority,
    required,
    suggestedDefault,
    exampleAnswer,
    answered:  false,
    answer:    null,
    createdAt: new Date().toISOString(),
  };
}

export class QuestionGenerator {
  generate(
    projectId:       string,
    reportId:        string,
    ctx:             AIContext | null,
    existingAnswers: ExistingAnswer[] = [],
  ): ReadinessQuestion[] {
    const answered = new Set(
      existingAnswers.filter(a => a.answered).map(a => a.category),
    );

    const questions: ReadinessQuestion[] = [];

    // ─── Hosting ──────────────────────────────────────────────────────────────
    if (!answered.has("hosting")) {
      const frameworks = ctx?.frameworks?.map(f => f.name).join(", ") ?? "your framework";
      const detected   = ctx?.frameworks?.find(f => f.category === "fullstack" || f.category === "frontend")?.name;
      const suggestion = detected
        ? detected.toLowerCase().includes("next") ? "Vercel" : "Render"
        : "Render";

      questions.push(q(
        projectId, reportId,
        "hosting", "critical", true,
        `Which hosting provider do you want to deploy to?`,
        `Your project uses ${frameworks}. We need a hosting target to generate the deployment plan.`,
        "Vercel",
        suggestion,
      ));
    }

    // ─── Database ─────────────────────────────────────────────────────────────
    const detectedDbs = ctx?.databases ?? [];
    if (detectedDbs.length === 0 && !answered.has("database")) {
      questions.push(q(
        projectId, reportId,
        "database", "high", false,
        "Does your app need a database? If yes, which one?",
        "We couldn't detect a database in your project. If your app is stateless, answer 'none'.",
        "PostgreSQL (Neon)",
        "none",
      ));
    } else if (detectedDbs.length > 0 && !answered.has("database")) {
      const dbName = detectedDbs[0]?.name ?? "your database";
      questions.push(q(
        projectId, reportId,
        "database", "high", true,
        `Which hosted database provider should be used for ${dbName}?`,
        `Your project uses ${dbName}. We need a hosted database provider to complete the deployment plan.`,
        "Neon (PostgreSQL)",
        "Neon",
      ));
    }

    // ─── Environment ─────────────────────────────────────────────────────────
    const envVars = ctx?.environment?.required ?? [];
    if (!answered.has("environment")) {
      if (envVars.length > 0) {
        questions.push(q(
          projectId, reportId,
          "environment", "critical", true,
          `Your app requires environment variables. Have you set them up for production?\n\nRequired: ${envVars.slice(0, 8).join(", ")}${envVars.length > 8 ? ` (+${envVars.length - 8} more)` : ""}`,
          "Missing env vars are the most common cause of deployment failures.",
          "Yes, all are ready",
          null,
        ));
      } else if (!ctx?.environment?.hasDocumentation) {
        questions.push(q(
          projectId, reportId,
          "environment", "medium", false,
          "Does your app use any environment variables? If yes, list the required ones.",
          "We couldn't detect env var documentation. This helps us generate a complete deployment checklist.",
          "DATABASE_URL, JWT_SECRET",
          "none",
        ));
      }
    }

    // ─── Authentication ───────────────────────────────────────────────────────
    const hasAuth = ctx?.security?.hasAuthProvider ?? false;
    if (!hasAuth && !answered.has("authentication")) {
      questions.push(q(
        projectId, reportId,
        "authentication", "medium", false,
        "Does your app require user authentication?",
        "We didn't detect an auth provider. If your app is public or internal-only, answer 'no'.",
        "Yes, using Clerk",
        "no",
      ));
    }

    // ─── Repository ───────────────────────────────────────────────────────────
    if (!answered.has("repository")) {
      questions.push(q(
        projectId, reportId,
        "repository", "high", true,
        "What is your Git repository URL? (GitHub, GitLab, Bitbucket, etc.)",
        "Most hosting providers deploy directly from a Git repository.",
        "https://github.com/myorg/myapp",
        null,
      ));
    }

    // ─── Domain ───────────────────────────────────────────────────────────────
    if (!answered.has("domain")) {
      questions.push(q(
        projectId, reportId,
        "domain", "low", false,
        "Do you have a custom domain for this deployment?",
        "Hosting providers assign a default subdomain, but production apps typically use a custom domain.",
        "myapp.com",
        "Use provider subdomain for now",
      ));
    }

    // ─── AI Provider ─────────────────────────────────────────────────────────
    const aiProviders  = ctx?.services?.aiProviders ?? [];
    const hasAI        = ctx?.services?.hasAIProviders ?? false;
    if (hasAI && !answered.has("ai_provider")) {
      questions.push(q(
        projectId, reportId,
        "ai_provider", "high", true,
        `Your app uses AI features (detected: ${aiProviders.join(", ") || "unknown"}). Which AI provider API key will you use in production?`,
        "AI API keys must be set as environment variables in your hosting provider's settings.",
        "OPENAI_API_KEY=sk-...",
        null,
      ));
    } else if (!hasAI && !answered.has("ai_provider")) {
      questions.push(q(
        projectId, reportId,
        "ai_provider", "low", false,
        "Does your app use any AI or LLM features in production?",
        "If yes, you'll need to configure API keys on your hosting provider.",
        "No",
        "no",
      ));
    }

    return questions;
  }
}

export const questionGenerator = new QuestionGenerator();
