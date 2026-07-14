/**
 * Authentication Provider Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

const AUTH_RULES: Array<{ name: string; deps: string[] }> = [
  { name: "Clerk",         deps: ["@clerk/nextjs","@clerk/clerk-sdk-node","@clerk/backend","@clerk/react"] },
  { name: "NextAuth",      deps: ["next-auth","@auth/core","@auth/nextjs"] },
  { name: "Supabase Auth", deps: ["@supabase/supabase-js","@supabase/ssr"] },
  { name: "Firebase Auth", deps: ["firebase","firebase-admin"] },
  { name: "Passport",      deps: ["passport","passport-local","passport-jwt"] },
  { name: "Auth0",         deps: ["auth0","@auth0/nextjs-auth0","@auth0/auth0-react"] },
  { name: "Lucia",         deps: ["lucia","@lucia-auth/adapter-postgresql"] },
  { name: "Better Auth",   deps: ["better-auth"] },
  { name: "JWT",           deps: ["jsonwebtoken","jose","@hapi/iron"] },
];

export function detectAuth(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of AUTH_RULES) {
    if (seen.has(rule.name)) continue;
    for (const dep of rule.deps) {
      if (ctx.allDependencyNames.has(dep)) {
        detected.push({ name: rule.name, confidence: "high", evidence: `dep:${dep}` });
        seen.add(rule.name);
        break;
      }
    }
  }

  return detected;
}
