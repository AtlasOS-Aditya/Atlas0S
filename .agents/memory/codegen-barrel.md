---
name: Codegen barrel fix
description: Orval appends to the barrel file rather than replacing it; must delete it before running codegen.
---

When `lib/api-spec/orval.config.ts` is configured without a `schemas` output block, Orval still appends `export * from './generated/types'` to `lib/api-zod/src/index.ts` if that file already exists from a previous run. The barrel ends up with duplicate/stale exports which cause TS2308 collisions.

**Rule:** Before every `pnpm --filter @workspace/api-spec run codegen` run, delete the stale barrel first:
```
rm -f lib/api-zod/src/index.ts && rm -rf lib/api-zod/src/generated/types
```

**Why:** Orval doesn't overwrite the barrel — it appends its exports to whatever is there. Deleting the file lets Orval create it fresh with only the correct exports.

**How to apply:** Any time codegen fails with "Cannot find module './generated/types'" or TS2308 collisions in the barrel, this is the fix.
