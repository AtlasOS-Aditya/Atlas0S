---
name: Atlas OS ZIP path mismatch & storage list non-recursive
description: Three bugs that caused intelligence analysis to detect nothing when a ZIP is uploaded — wrong path keys in contentMap, isOrchestration missing compound commands, and list() being non-recursive.
---

## Bug 1 — loadZipContent stored content under normalised path but DB has raw path

**Rule:** `loadZipContent` must store content under BOTH the normalised (prefix-stripped) path AND the raw ZIP entry path (which matches the DB file path stored by the upload service via yauzl).

**Why:** The upload service (yauzl) stores DB file paths using the raw ZIP entry name including any root folder prefix (e.g. `Atlas0S-replit-agent/artifacts/atlas-os/package.json`). AdmZip also gives the same raw path. The fix: `contentMap.set(rawPath, text)` when `rawPath !== normalised`.

**How to apply:** In `loadZipContent`, after `contentMap.set(normalised, text)`, add `if (rawPath !== normalised) contentMap.set(rawPath, text)`.

---

## Bug 2 — isOrchestration only matched commands that start with orchestration pattern

**Rule:** `isOrchestration(cmd)` must split on `&&` / `||` and test each clause — the orchestration clause may not be first.

**Why:** Root `package.json` build script is `"pnpm run typecheck && pnpm -r --if-present run build"`. The old regex used `^`, so only the first clause was tested. Since `pnpm run typecheck` is not orchestration, the whole command was kept as-is instead of being replaced by the child app's `vite build`.

**How to apply:** `return cmd.split(/&&|\|\|/).some(clause => ORCHESTRATION.test(clause));`

---

## Bug 3 — LocalStoragePlugin.list() is non-recursive; ZIP stored in subdirectory

**Rule:** `loadZipContent` must use `storage.list(prefix, { recursive: true })`. The local storage plugin stores uploads in a sub-folder (`projects/{id}/uploads/{uploadId}/file.zip`), so non-recursive listing of `projects/{id}/uploads/` returns empty.

**Why:** The upload service creates a UUID subdirectory per upload. The non-recursive `list()` only scans the immediate `uploads/` directory and sees only subdirectory entries which are filtered by `e.isFile()` — so it returns `[]`, leaving `contentMap` empty.

**How to apply:** 
- `IStorageProviderPlugin.list(prefix?, options?: { recursive?: boolean })`
- `LocalStoragePlugin.list` walks subdirectories when `options?.recursive === true`
- `loadZipContent` calls `storage.list(..., { recursive: true })`

---

## Bug 4 — buildContext package.json lookup only tries full DB path

**Rule:** `buildContext` must try THREE keys: full DB path → prefix-stripped path → basename. The prefix-stripped path is always reliably stored in `contentMap` and acts as a guaranteed fallback.

**Why:** Even with Bug 3 fixed, if AdmZip and yauzl ever give different raw path strings, the full DB path lookup would miss. Computing `dbRootPrefix` from DB file paths and stripping it gives the normalised key that `loadZipContent` always stores.

**How to apply:** In `buildContext`, compute `dbRootPrefix` from DB file paths (same algorithm as `loadZipContent`), then `getContent(f) = contentMap.get(f.path) ?? contentMap.get(f.path.slice(dbRootPrefix.length)) ?? contentMap.get(f.name)`.

---

## Post-fix verified results (Atlas OS project)
- contentMapSize: 27 (was 0)
- packageJsonCount: 9 (was 0)
- hasReact: true (was false)
- Intelligence score: 87 (was 80 via file-presence only)
- AI context completeness: 100 (was 60)
- Knowledge graph: 74 nodes (was 30)
- Structured plan confidence: 80% (was 29%)
- Build command: `vite build --config vite.config.ts`
- Output directory: `dist`
- Missing fields: [] (was 4 fields missing)
