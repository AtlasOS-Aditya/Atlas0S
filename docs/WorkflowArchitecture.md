# Workflow Architecture

## System Overview

```
WorkflowEngineService (façade / singleton)
├── WorkflowRegistry        — in-memory definition store
├── WorkflowRunner          — execution orchestrator
│   ├── StepFactory         — creates step instances by type
│   ├── WorkflowState       — validates status transitions
│   └── WorkflowContext     — expression evaluator + context helpers
├── WorkflowScheduler       — trigger runs by type or id
├── WorkflowRepository      — PostgreSQL persistence (Drizzle ORM)
├── WorkflowValidator       — pre-execution definition validation
├── WorkflowBuilder         — fluent definition construction API
├── WorkflowPluginRegistry  — plugin extension points
└── templates/              — 10 built-in empty workflow templates
```

## Database Schema

### `workflow_definitions`
| Column | Type | Description |
|--------|------|-------------|
| id | text PK | UUID |
| name | text | Human-readable name |
| type | text | WorkflowType enum value |
| description | text | Purpose description |
| version | integer | Monotonically increasing |
| steps | jsonb | StepDefinition[] |
| variables | jsonb | Default variable values |
| tags | jsonb | string[] |
| created_at / updated_at | timestamp | Audit fields |

### `workflow_runs`
| Column | Type | Description |
|--------|------|-------------|
| id | text PK | UUID |
| definition_id | text FK | → workflow_definitions |
| project_id | text FK | → projects (nullable) |
| status | text | WorkflowStatus |
| current_step_index | integer | Next step to execute |
| total_steps | integer | Steps in definition |
| context | jsonb | WorkflowContext snapshot |
| variables | jsonb | Mutable runtime variables |
| error | text | Last error message |
| started_at / completed_at | timestamp | Timing |

### `workflow_step_runs`
| Column | Type | Description |
|--------|------|-------------|
| id | text PK | UUID |
| run_id | text FK | → workflow_runs |
| step_id | text | StepDefinition.id |
| step_name | text | Display name |
| step_index | integer | Position in run |
| step_type | text | StepType |
| status | text | StepStatus |
| result | jsonb | Step output |
| error | text | Error message |
| attempts | integer | Retry count |
| duration_ms | integer | Execution time |

### `workflow_history`
| Column | Type | Description |
|--------|------|-------------|
| id | text PK | UUID |
| run_id | text FK | → workflow_runs |
| event_type | text | e.g. "status_transition", "step_completed" |
| from_status / to_status | text | State machine transition |
| step_id | text | Associated step (nullable) |
| payload | jsonb | Additional event data |

## Design Patterns

| Pattern | Where used |
|---------|-----------|
| State Pattern | `WorkflowState` — legal transition table |
| Strategy Pattern | `WorkflowDefinition` — interchangeable execution strategies |
| Factory Pattern | `StepFactory` — step creation by type |
| Command Pattern | `WorkflowRepository` — encapsulated DB operations |
| Builder Pattern | `WorkflowBuilder` — fluent definition construction |
| Façade Pattern | `WorkflowEngineService` — unified public API |
| Observer Pattern | EventBus integration — publish on every lifecycle event |
| Plugin Pattern | `WorkflowPluginRegistry` — step/template/action/enrichment plugins |

## Event Bus Integration

Every workflow transition publishes to the Atlas event bus:

| Event | Trigger |
|-------|---------|
| `WorkflowStarted` | Run created and queued |
| `WorkflowCompleted` | All steps finished successfully |
| `WorkflowFailed` | A step failed and retries exhausted |
| `WorkflowCancelled` | Cancelled via API |
| `WorkflowPaused` | Paused via API |
| `WorkflowResumed` | Resumed via API |
| `WorkflowStepCompleted` | A step finished successfully |
| `WorkflowStepFailed` | A step failed |

## Execution Flow

```
POST /workflow-runs
  └─ WorkflowEngineService.startRun()
       ├─ Plugin enrichment (context enrichment plugins)
       ├─ Action map injection
       └─ WorkflowRunner.start()
            ├─ workflowRepository.createRun()   ← DB record
            ├─ eventBus.publish(WorkflowStarted)
            └─ setImmediate(_execute)            ← async, 202 returned

_execute()
  ├─ _transition(pending → running)
  └─ for each step:
       ├─ Check: paused? → _waitForResume()
       ├─ Check: condition? → skip if false
       ├─ _runStep()
       │    ├─ StepFactory.create(definition)
       │    ├─ impl.initialize()
       │    ├─ impl.execute()  [with timeout wrapper]
       │    ├─ updateStepRun() [DB]
       │    └─ eventBus.publish(StepCompleted/Failed)
       ├─ WAITING? → _transition(running → waiting) → poll
       ├─ FAILED? → _handleRetry() or _fail()
       └─ Merge output variables into context
  └─ _complete() or _fail()
```
