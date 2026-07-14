/**
 * Language Detector
 * Detects programming languages from file extensions.
 */
import type { DetectedLanguage, DetectionContext } from "../types";

const EXTENSION_TO_LANGUAGE: Record<string, string> = {
  ".ts":   "TypeScript",
  ".tsx":  "TypeScript",
  ".mts":  "TypeScript",
  ".cts":  "TypeScript",
  ".js":   "JavaScript",
  ".jsx":  "JavaScript",
  ".mjs":  "JavaScript",
  ".cjs":  "JavaScript",
  ".py":   "Python",
  ".java": "Java",
  ".kt":   "Kotlin",
  ".go":   "Go",
  ".php":  "PHP",
  ".cs":   "C#",
  ".rs":   "Rust",
  ".rb":   "Ruby",
  ".dart": "Dart",
  ".swift":"Swift",
  ".cpp":  "C++",
  ".c":    "C",
  ".h":    "C/C++",
};

/** Extensions to ignore when counting code files */
const IGNORED: Set<string> = new Set([
  ".json", ".lock", ".md", ".txt", ".log", ".env", ".yaml", ".yml",
  ".toml", ".xml", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".ico",
  ".woff", ".woff2", ".eot", ".ttf", ".otf", ".css", ".scss", ".sass",
  ".html", ".htm", ".map", ".d.ts",
]);

export function detectLanguages(ctx: DetectionContext): DetectedLanguage[] {
  const langCounts = new Map<string, number>();
  let total = 0;

  for (const [ext, count] of ctx.extensions) {
    const lang = EXTENSION_TO_LANGUAGE[ext];
    if (!lang || IGNORED.has(ext)) continue;
    langCounts.set(lang, (langCounts.get(lang) ?? 0) + count);
    total += count;
  }

  if (total === 0) return [];

  return [...langCounts.entries()]
    .map(([name, fileCount]) => ({
      name,
      fileCount,
      percentage: Math.round((fileCount / total) * 100),
    }))
    .sort((a, b) => b.fileCount - a.fileCount);
}
