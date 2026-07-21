---
name: Atlas OS ZIP content-map path mismatch
description: Upload service stores DB file paths with the raw ZIP entry name (including root prefix); loadZipContent strips the root prefix. This caused nested package.json lookups to always miss.
---

# ZIP Path Mismatch Bug

## The Rule
In `loadZipContent`, content must be stored under BOTH the normalized path AND the raw (unprefixed) path.

**Why:** The upload service (yauzl) stores file paths in the DB using the raw ZIP entry name — e.g. `atlas-os/artifacts/atlas-os/package.json`. `loadZipContent` (AdmZip) strips the root prefix and stores content under `artifacts/atlas-os/package.json`. When `buildContext` calls `contentMap.get(f.path)`, the DB path includes the prefix so the lookup misses. The basename fallback `contentMap.get("package.json")` returns the last-processed package.json, which may be wrong, and only one unique package.json makes it into `packageJsons`. Result: `allDependencyNames` is nearly empty, React goes undetected, build command is null, everything shows UNKNOWN.

**How to apply:** In `loadZipContent`, after `contentMap.set(normalised, text)`, also add `if (rawPath !== normalised) contentMap.set(rawPath, text)`. This ensures both lookup styles hit.

## Secondary issue (post-merge)
After task agents merge new schema files, the `lib/db/dist/` compiled declarations can go stale (missing new `.d.ts` files). Run `cd lib/db && pnpm exec tsc --build` to regenerate, then `pnpm run push` to sync the DB. TypeScript composite builds use the dist declarations, not the source directly.
