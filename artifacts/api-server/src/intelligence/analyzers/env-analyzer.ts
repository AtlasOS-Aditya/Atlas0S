/**
 * Environment Variable Analyzer
 * Reads .env.example, .env, and source code to extract variable usage.
 */
import type { DetectionContext, EnvironmentResult } from "../types";

/** Parse a .env-format file into a list of variable names */
function parseEnvFile(content: string): string[] {
  const names: string[] = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (/^[A-Z0-9_]+$/.test(key)) names.push(key);
  }
  return names;
}

/**
 * Env vars that are auto-injected by the Replit platform or the host provider
 * and should never be surfaced as "required by the user to configure".
 */
const PLATFORM_INJECTED_VARS = new Set([
  // Replit runtime
  "REPL_ID", "REPL_SLUG", "REPL_OWNER", "REPL_PUBKEYS", "REPLIT_DB_URL",
  "REPLIT_CLUSTER", "REPLIT_DOMAINS", "REPLIT_DEV_DOMAIN",
  // Replit artifact routing (set by the platform per-artifact)
  "BASE_PATH",
  // Standard Node/build vars always set by the runtime
  "NODE_ENV", "PORT",
]);

/** Extract process.env.XXX / env.XXX references from source content */
function extractEnvRefs(content: string): string[] {
  const refs = new Set<string>();
  // process.env.SOMETHING or process.env["SOMETHING"]
  for (const m of content.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
    if (m[1]) refs.add(m[1]);
  }
  for (const m of content.matchAll(/process\.env\["([A-Z0-9_]+)"\]/g)) {
    if (m[1]) refs.add(m[1]);
  }
  // import.meta.env.VITE_XXX
  for (const m of content.matchAll(/import\.meta\.env\.([A-Z0-9_]+)/g)) {
    if (m[1]) refs.add(m[1]);
  }
  // os.environ["XXX"] or os.getenv("XXX")
  for (const m of content.matchAll(/os\.(?:environ\[|getenv\()["']([A-Z0-9_]+)["']/g)) {
    if (m[1]) refs.add(m[1]);
  }
  return [...refs];
}

export function analyzeEnvironment(ctx: DetectionContext): EnvironmentResult {
  // Check for .env.example / .env.sample
  const exampleKeys = [".env.example", ".env.sample", ".env.template"];
  const envExamplePath = exampleKeys.find(k => ctx.fileNames.has(k) || ctx.contentMap.has(k));
  const hasEnvExample = !!envExamplePath;

  // Check if a .env file is committed (bad practice)
  const hasEnvCommitted = ctx.fileNames.has(".env");

  // Parse .env.example for documented variables
  let exampleVars: string[] = [];
  if (envExamplePath) {
    const content = ctx.contentMap.get(envExamplePath) ?? "";
    exampleVars = parseEnvFile(content);
  }

  // Parse actual .env files present in content map
  const actualEnvContent = ctx.contentMap.get(".env") ?? "";
  const actualVars = parseEnvFile(actualEnvContent);

  // Extract references from source files
  const referencedVars = new Set<string>();
  for (const [, content] of ctx.contentMap) {
    for (const ref of extractEnvRefs(content)) {
      referencedVars.add(ref);
    }
  }

  // Classify — strip platform-injected vars from every source
  const allKnown = new Set([...exampleVars, ...actualVars]);
  const filterPlatform = (names: string[]) =>
    names.filter(n => !PLATFORM_INJECTED_VARS.has(n));
  const required = filterPlatform(
    exampleVars.length > 0 ? exampleVars : [...referencedVars],
  );
  const optional: string[] = [];

  // Generate .env.example content
  const exampleLines = required.map(k => `${k}=`);
  const envExampleContent = exampleLines.join("\n");

  return {
    required,
    optional,
    envExampleContent,
    hasEnvExample,
    hasEnvCommitted,
  };
}
