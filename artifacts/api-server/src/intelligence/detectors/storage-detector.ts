/**
 * Storage Provider Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

const STORAGE_RULES: Array<{ name: string; deps: string[] }> = [
  { name: "AWS S3",           deps: ["@aws-sdk/client-s3","aws-sdk","@aws-sdk/s3-request-presigner"] },
  { name: "Cloudflare R2",    deps: ["@cloudflare/workers-types"] },
  { name: "Cloudinary",       deps: ["cloudinary","next-cloudinary"] },
  { name: "Supabase Storage", deps: ["@supabase/supabase-js","@supabase/storage-js"] },
  { name: "Firebase Storage", deps: ["firebase","firebase-admin"] },
  { name: "Uploadthing",      deps: ["uploadthing","@uploadthing/react"] },
  { name: "Minio",            deps: ["minio"] },
];

export function detectStorage(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of STORAGE_RULES) {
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
