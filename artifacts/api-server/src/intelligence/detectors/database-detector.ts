/**
 * Database Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

interface DbRule { name: string; deps?: string[]; envPatterns?: string[]; confidence: "high" | "medium" | "low" }

const DB_RULES: DbRule[] = [
  { name: "PostgreSQL",  deps: ["pg","postgres","@neondatabase/serverless","@supabase/supabase-js"],    confidence: "high" },
  { name: "Neon",        deps: ["@neondatabase/serverless"],                                            confidence: "high" },
  { name: "Supabase",    deps: ["@supabase/supabase-js","@supabase/ssr"],                               confidence: "high" },
  { name: "MySQL",       deps: ["mysql2","mysql","@planetscale/database"],                              confidence: "high" },
  { name: "PlanetScale", deps: ["@planetscale/database"],                                               confidence: "high" },
  { name: "SQLite",      deps: ["better-sqlite3","sqlite3","@libsql/client","@turso/sdk"],              confidence: "high" },
  { name: "MongoDB",     deps: ["mongodb","mongoose"],                                                  confidence: "high" },
  { name: "Redis",       deps: ["redis","ioredis","@upstash/redis"],                                    confidence: "high" },
  { name: "Firebase",    deps: ["firebase","firebase-admin"],                                           confidence: "high" },
];

export function detectDatabases(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of DB_RULES) {
    if (seen.has(rule.name)) continue;
    for (const dep of rule.deps ?? []) {
      if (ctx.allDependencyNames.has(dep)) {
        detected.push({ name: rule.name, confidence: rule.confidence, evidence: `dep:${dep}` });
        seen.add(rule.name);
        break;
      }
    }
  }

  return detected;
}
