---
name: Atlas OS Mission 8 — Deployment Readiness & Smart Questions
description: Architecture, engine design, DB schema, routing, and UI for the Deployment Readiness system
---

## What was built

Deployment Readiness Analyzer + Smart Question Engine + Deployment Summary. Atlas now tells the user exactly what is needed before deployment, generates only the questions that are missing, tracks answers, and recalculates readiness score dynamically.

## File layout

**DB schema:** `lib/db/src/schema/deployment.ts` — 3 tables: `readiness_reports`, `deployment_questions`, `deployment_summaries`. Added `export * from "./deployment"` to schema/index.ts.

**Backend:** `artifacts/api-server/src/deployment-readiness/`
- `types.ts` — all types: QuestionCategory (7), QuestionPriority (4), ReadinessQuestion, ReadinessChecklistItem, ReadinessCategory, ReadinessReport, DeploymentSummary, MissingInfo, DeploymentReadinessResult
- `readiness-analyzer.ts` — ReadinessAnalyzer + singleton; builds 6 weighted categories (repository 10%, build 20%, environment 20%, hosting 25%, database 15%, security 10%); returns ReadinessReport with blockers/warnings/improvements/checklist
- `question-generator.ts` — QuestionGenerator + singleton; generates only unanswered questions per category; 7 categories: hosting, database, environment, authentication, repository, domain, ai_provider
- `missing-info-detector.ts` — MissingInfoDetector + singleton; detects 8 missing info types from AI context + question answers
- `deployment-summary-builder.ts` — DeploymentSummaryBuilder + singleton; detects stack from AI context; gets provider recommendations from ProviderEngineService; estimates cost and deployment time
- `deployment-readiness-repository.ts` — DeploymentReadinessRepository + singleton; Drizzle CRUD for all 3 tables; answers update existing question rows
- `deployment-readiness-service.ts` — DeploymentReadinessService + singleton (public façade); analyze(), getReport(), getChecklist(), getQuestions(), answerQuestion(), getSummary(); answerQuestion re-analyzes automatically

**Routes:** `artifacts/api-server/src/routes/v1/deployment.ts` — mounted at `/projects/:id` with `{ mergeParams: true }`. Endpoints:
- `GET /projects/:id/readiness` — run analysis + return full result
- `GET /projects/:id/readiness/checklist` — flat checklist
- `GET /projects/:id/questions` — all questions
- `POST /projects/:id/questions/:qid/answer` — answer question + re-analyze
- `GET /projects/:id/deployment-summary` — summary (auto-analyzes if missing)

Mounted in `routes/v1/index.ts` as: `router.use("/projects/:id", deploymentRouter)`

**Frontend:** `artifacts/atlas-os/src/`
- `types/deployment.ts` — mirrors backend types + UI helpers (CATEGORY_LABELS, PRIORITY_COLORS, SEVERITY_COLORS)
- `hooks/use-deployment.ts` — useReadiness, useChecklist, useDeploymentQuestions, useDeploymentSummary, useAnswerQuestion, useReanalyze
- `components/deployment/ReadinessScore.tsx` — SVG ring dial with color by score; CategoryBar component for weighted progress bars
- `components/deployment/DeploymentChecklist.tsx` — grouped by severity (critical/warning/optional/passing) with status icons
- `components/deployment/SmartQuestions.tsx` — collapsible question cards with inline answer form; grouped by category; uses suggestedDefault and exampleAnswer
- `components/deployment/DeploymentSummaryCard.tsx` — detected stack + recommendations + confidence bar
- `components/deployment/DeploymentDashboard.tsx` — project selector dropdown, 4 stat cards, 4 tabs (Overview/Checklist/Questions/Summary), Deploy button (disabled until score=100)
- `pages/deployment.tsx` — loads projects list from `/api/v1/projects`, passes to DeploymentDashboard

**Sidebar:** Added "Deployment" nav item with `Rocket` icon at `/deployment`

## Key design decisions

**Score = 0 without any questions answered:** The hosting category (25% weight) starts at 0 because no hosting provider is selected. Answering the hosting question brings it to 100, adding 25 points to the overall score.

**answerQuestion triggers full re-analyze:** When a question is answered, the service immediately re-runs analyze() to recalculate everything. The new report/questions/summary are returned to the client. TanStack Query cache is invalidated across all 4 keys.

**Questions are not regenerated if already answered:** questionGenerator.generate() takes existingAnswers and skips any category that already has an answered question. Categories with answered questions are excluded from the pending list.

**Projects API response shape:** `/api/v1/projects` returns `{ items: [...] }` not `{ data: [...] }`. The deployment page uses `j.items ?? j.data` to handle both.

**AIContextSecurity vs AIContextEnvironment:** `committedSecrets` is on `AIContextEnvironment`, NOT `AIContextSecurity`. Security has: hasAuthProvider, authProviders, hasEnvSecrets, secretsInCode, dependencyCount, devDependencyCount.

**DB import path:** Always `import { db } from "@workspace/db"` — never `"../lib/db"`.

**mergeParams: true on deployment router:** Required because the router is mounted at `/projects/:id` but the route handlers access `req.params.id`. Without mergeParams, the :id param is not available.

**Deploy button stays disabled until score=100:** Score 100 requires all critical items to pass (hosting selected, hosting analyzed, build command defined, no committed secrets, no committed env files). In practice this requires: all 7 question categories answered + no security issues.
