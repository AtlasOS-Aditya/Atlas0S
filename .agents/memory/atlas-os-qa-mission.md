---
name: Atlas OS QA Mission Results
description: Bugs found and fixed during end-user QA testing of all 11 missions.
---

## Bug: useExportPlan hardcoded "placeholder" projectId
`artifacts/atlas-os/src/hooks/use-deployment-plan.ts` — `useExportPlan` mutation signature must include `projectId` alongside `planId`.
`artifacts/atlas-os/src/components/deployment-plan/PlanExportButtons.tsx` — needs `projectId` prop.
`artifacts/atlas-os/src/components/deployment-plan/DeploymentPlanDashboard.tsx` — must pass `selectedProjectId!` to `PlanExportButtons`.
**Why:** The export URL was `/api/v1/projects/placeholder/deployment-plan/:planId/export` — always 500.

## Bug: Error message format mismatch in hooks
Backend returns `{ error: { code, message } }` (object) not `{ error: "string" }`.
Hooks were throwing `[object Object]` as the error message.
**Fix pattern:** `const msg = typeof json.error === "string" ? json.error : json.error?.message`
Fixed in: `use-knowledge-graph.ts`, `use-ai-engine.ts`, `use-credentials.ts`, `use-repositories.ts`, `use-deployment-runs.ts`

## Bug: /system route missing
Sidebar linked to `/system` but no route in App.tsx and no page file existed.
**Fix:** Created `artifacts/atlas-os/src/pages/system.tsx` (platform status + service health + resource stats). Added route to App.tsx.

## Bug: buttonVariants not exported from button.tsx
Three shadcn components (`alert-dialog`, `calendar`, `pagination`) import `buttonVariants` — was missing.
**Fix:** Extracted variant/size maps into `buttonVariants()` helper function, exported it. Zero TS errors after.

## Bug: project-detail.tsx TypeScript errors
`useGetProjectFiles` and `useGetProjectHistory` don't accept `{ query: ... }` as second param.
**Fix:** Removed the unnecessary second argument (id is always defined at call site due to early return guard).

## Pattern: ZIP upload was fake (fixed in previous session)
`simulateUpload()` was a fake timer — replaced with real XMLHttpRequest to `POST /api/v1/projects/:id/upload`.
