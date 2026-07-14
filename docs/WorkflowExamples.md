# Workflow Examples

## Example 1 — Validation Workflow

A simple workflow that validates a project before any deployment action.

```typescript
const validationWorkflow = WorkflowBuilder
  .create("Project Validation", "validation", "my-validation-wf")
  .withDescription("Validates project configuration before deployment")
  .addValidationStep("Check project context", ["projectId"], ["project"])
  .addConditionStep("Has start command", "variables.hasStartCommand === true")
  .addValidationStep("Check environment", ["NODE_ENV"])
  .addNotificationStep("Validation complete", "Project {{projectId}} passed validation")
  .build();

await workflowEngineService.registerDefinition(validationWorkflow);

// Run it
const run = await workflowEngineService.startRun(validationWorkflow.id, {
  projectId: "my-project-id",
  variables: { hasStartCommand: true, NODE_ENV: "production" },
});
```

## Example 2 — Approval Gate

A workflow that requires human sign-off before proceeding.

```typescript
const approvalWorkflow = WorkflowBuilder
  .create("Deployment Approval", "deployment_planning", "approval-wf")
  .addActionStep("Build deployment plan", "build-plan")
  .addApprovalStep("Manager approval", "Please review the deployment plan", ["manager@acme.com"])
  .addConditionStep("Approved?", "variables.approved === true")
  .addNotificationStep("Approved!", "Deployment approved. Proceeding.")
  .build();
```

**Flow:**
1. "Build deployment plan" runs immediately
2. "Manager approval" puts the run in `waiting` state
3. Manager calls `PATCH /api/v1/workflow-runs/:id` with `{ action: "provide-input", variables: { approved: true } }`
4. Run resumes — condition passes — notification fires

## Example 3 — Retry with Backoff

A step that retries on transient failure with exponential backoff.

```typescript
const workflow = WorkflowBuilder
  .create("Resilient Analysis", "project_analysis")
  .addStep({
    name: "Fetch external data",
    type: "action",
    config: { action: "fetch-external" },
    retryPolicy: {
      maxAttempts: 3,
      backoffMs: 500,
      backoffMultiplier: 2,   // 500ms → 1000ms → 2000ms
    },
    timeoutMs: 10_000,
  })
  .build();
```

## Example 4 — Conditional Branch

Skip expensive steps based on context.

```typescript
const workflow = WorkflowBuilder
  .create("Smart Analysis", "ai_context")
  .addActionStep("Quick scan", "quick-scan")
  .addConditionStep("Full scan needed?", "variables.quickScanScore < 60")
  .addActionStep("Deep analysis", "deep-analysis")   // skipped if score >= 60
  .addDecisionStep("Evaluate", "architecture")
  .build();

// addDecisionStep helper (raw addStep example):
function addDecisionStep(builder, name, decisionType) {
  return builder.addStep({
    name,
    type: "decision",
    config: { decisionType, minConfidence: 0.5 },
  });
}
```

## Example 5 — REST API Usage

```bash
# List all workflow definitions (templates)
GET /api/v1/workflow-definitions

# Start a run by definition id
POST /api/v1/workflow-runs
{
  "definitionId": "tpl-validation",
  "projectId": "abc123",
  "variables": { "env": "staging" }
}

# Start a run by type
POST /api/v1/workflow-runs
{ "type": "validation", "projectId": "abc123" }

# Start a run scoped to a project
POST /api/v1/projects/abc123/workflow-runs
{ "type": "project_analysis" }

# Get run status
GET /api/v1/workflow-runs/:runId

# Pause
PATCH /api/v1/workflow-runs/:runId
{ "action": "pause" }

# Resume with variables
PATCH /api/v1/workflow-runs/:runId
{ "action": "resume", "variables": { "key": "value" } }

# Provide input (unblocks waiting step)
PATCH /api/v1/workflow-runs/:runId
{ "action": "provide-input", "variables": { "approved": true } }

# Cancel
PATCH /api/v1/workflow-runs/:runId
{ "action": "cancel" }

# Run history (state machine transitions)
GET /api/v1/workflow-runs/:runId/history

# List runs for a project
GET /api/v1/projects/abc123/workflow-runs
```

## Workflow Types (10 templates)

| Type | ID | Purpose |
|------|----|---------|
| `project_analysis` | `tpl-project-analysis` | ZIP → Intelligence → Graph |
| `ai_context` | `tpl-ai-context` | Graph → AI Context |
| `decision` | `tpl-decision` | AI Context → Decisions |
| `smart_question` | `tpl-smart-question` | Smart Q&A (Mission 7) |
| `deployment_planning` | `tpl-deployment-planning` | Deployment plan |
| `deployment` | `tpl-deployment` | Execute deployment |
| `validation` | `tpl-validation` | Config validation |
| `monitoring` | `tpl-monitoring` | Health checks |
| `cost_optimization` | `tpl-cost-optimization` | Cost analysis |
| `migration` | `tpl-migration` | DB/infra migrations |

All templates ship with zero steps — steps are added as platform capabilities mature.
