# Workflow Engine

## Overview

The Atlas OS Workflow Engine is an orchestration layer that coordinates all platform operations. It sits above the Intelligence, Knowledge Graph, and AI Decision engines, providing a unified execution model for any multi-step process.

## Core Concepts

### Workflow Definition
A workflow definition is a named, versioned blueprint that describes a sequence of steps. Definitions are registered in the `WorkflowRegistry` and persisted in the `workflow_definitions` table.

```typescript
{
  id: string,
  name: string,
  type: WorkflowType,       // e.g. "project_analysis"
  description: string,
  version: number,
  steps: StepDefinition[],
  variables: Record<string, unknown>,
  tags: string[]
}
```

### Workflow Run
A run is a live execution of a definition. Each run has its own context, variables, and step run records. Runs are persisted in `workflow_runs` and `workflow_step_runs`.

### Workflow Context
Every step receives a `WorkflowContext` containing:
- `projectId` — optional owning project
- `project` — project metadata
- `knowledgeGraph` — graph data (if available)
- `aiContext` — AI context (if available)
- `decisionResults` — decision engine output (if available)
- `variables` — mutable key-value store that steps can read and write
- `metadata` — internal engine metadata (action handlers, rollback stack)

## Workflow States

```
draft → pending → running → completed
                ↘         ↘ failed → retrying → running
                  ↗        ↘ paused → running
                              cancelled
                              waiting → running
```

All state transitions are validated by `WorkflowState` — illegal transitions throw immediately.

## Step Lifecycle

Every step implements these methods:

| Method | Description |
|--------|-------------|
| `initialize(ctx)` | Pre-run setup; resource acquisition |
| `execute(ctx)` | Core execution logic (**required**) |
| `validate(ctx)` | Pre-flight check; returns errors/warnings |
| `rollback(ctx)` | Undo this step's side effects |
| `retry(ctx, attempt)` | Called on retry attempts (default: re-executes) |
| `timeout()` | Called when step exceeds `timeoutMs` |
| `health()` | Returns step health status |

## Built-in Step Types

| Type | Icon | Purpose |
|------|------|---------|
| `action` | ⚡ | Executes a registered action handler |
| `condition` | ◀▶ | Evaluates a boolean expression; skips if false |
| `decision` | 🧠 | Reads AI Decision Engine results |
| `input` | 📝 | Waits for external variable injection |
| `approval` | ✅ | Halts for human approval/rejection |
| `validation` | 🔍 | Asserts required context/variables are present |
| `notification` | 🔔 | Records/delivers a notification |
| `delay` | ⏱ | Pauses for a configurable duration |
| `retry` | 🔄 | Schedules retry of a prior failed step |
| `rollback` | ↩ | Invokes rollback() on prior steps in reverse |

## Execution Modes

- **Sequential** (default): steps run in definition order
- **Conditional**: a step is skipped if its `condition` expression evaluates to false
- **Parallel** (fan-in): steps with `dependsOn` set wait for their dependencies

## Condition Expressions

Simple, safe expressions — no `eval()`:

```
true / false
variables.approved === true
variables.score >= 80
variables.env !== 'production'
context.projectId                  (truthy check)
```

## Retry Policy

```typescript
retryPolicy: {
  maxAttempts: 3,        // total attempts including first
  backoffMs: 1000,       // initial backoff
  backoffMultiplier: 2   // exponential growth
}
```

## Waiting States (Input/Approval)

When a step returns `error: "WAITING:<key>"`, the runner:
1. Transitions the run to `waiting`
2. Polls until `variables[key]` is set
3. Resumes execution automatically

Inject variables via:
```
PATCH /api/v1/workflow-runs/:runId
{ "action": "provide-input", "variables": { "approved": true } }
```
