---
name: Atlas OS Mission 12A.1 — Deployment Plan Generator (Backend)
description: New StructuredDeploymentPlan domain model, generator, service method, and route added to existing deployment-planner module.
---

## What was built
- **New types** in `deployment-planner/types.ts`: `StructuredDeploymentPlan`, `StructuredFrontend`, `StructuredBackend`, `StructuredDatabase`, `StructuredEnvironment`, `StructuredSequenceStep`, `StructuredProviderRecommendations`, `StructuredProviderOption`, `StructuredSummary`, `DetectedOrUnknown`
- **New generator** `deployment-planner/plan-generator.ts` — `PlanGenerator` class, exported as `planGenerator`
- **New service method** `DeploymentPlanService.generateStructured(projectId)` — reads AIContext + readiness + provider recs, delegates to planGenerator
- **New route** `POST /api/v1/projects/:id/deployment-plan/structured` in `routes/v1/deployment-plan.ts`

## Key design decisions
**Why:** Mission spec required a focused 8-section domain model (Project/Frontend/Backend/Database/Environment/DeploymentSequence/ProviderRecommendations/Confidence/Summary) separate from the M-009 full plan.

**Rule:** Uses "UNKNOWN" (literal string) for any field that cannot be detected from existing analysis — never invents values.

**How to apply:** The generator reuses `recommendationEngine.generate()` (filters to frontend/backend/database roles), `aiEngineService.getContext()`, and `deploymentReadinessService.analyze()`. Does NOT re-run repository analysis.

## Confidence formula
- 60% weight on readiness score (0–100)
- 40% weight on field completeness (frontend fw, backend fw, database detected, build/start command, package manager)

## Output directory inference
- Maps framework name substring → default output dir (next→.next, vite→dist, react→build, angular→dist, nuxt→.output, etc.)
- Falls back to UNKNOWN

## Migration tool detection
- Scans `ctx.dependencies.production + development` for known substrings (prisma, drizzle-kit, typeorm, sequelize-cli, knex, alembic, flyway, liquibase, django, db-migrate)
- Falls back to UNKNOWN
