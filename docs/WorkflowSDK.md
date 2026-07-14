# Workflow SDK

## WorkflowBuilder API

The fluent builder constructs `WorkflowDefinition` objects programmatically.

```typescript
import { WorkflowBuilder } from "../workflow-engine/workflow-builder";

const definition = WorkflowBuilder
  .create("My Workflow", "validation")          // name, type
  .withDescription("Validates project setup")
  .withVersion(2)
  .withVariable("minScore", 70)
  .withTags("validation", "quality")
  .addValidationStep("Check inputs", ["projectId"], ["project"])
  .addConditionStep("Score check", "variables.score >= variables.minScore")
  .addNotificationStep("Notify team", "Validation passed for {{projectId}}", "system")
  .build();
```

### Step helpers

| Method | Generated step |
|--------|---------------|
| `addActionStep(name, action, config?)` | `action` step invoking named handler |
| `addValidationStep(name, vars?, ctx?)` | `validation` step checking required keys |
| `addConditionStep(name, expression)` | `condition` step with expression |
| `addDelayStep(name, ms)` | `delay` step |
| `addNotificationStep(name, msg, channel?)` | `notification` step |
| `addApprovalStep(name, msg, approvers?)` | `approval` step |
| `addStep(partial)` | Raw step with any config |

## Writing a Custom Step

```typescript
import { BaseStep } from "../steps/base-step";
import type { WorkflowContext, StepResult } from "../types";

export class MyCustomStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const param = this.getConfig<string>("param", "default");
    
    try {
      // ... your logic ...
      return this.success({ result: "ok" }, { outputKey: "value" });
    } catch (err) {
      return this.failure(err instanceof Error ? err.message : String(err));
    }
  }

  async validate(context: WorkflowContext) {
    if (!this.getConfig("param", null)) {
      return { valid: false, errors: ["param is required"] };
    }
    return { valid: true, errors: [] };
  }

  async rollback(context: WorkflowContext): Promise<void> {
    // undo side effects
  }
}
```

Register with StepFactory:
```typescript
import { StepFactory } from "../steps/step-factory";
StepFactory.registerFactory("my-custom", MyCustomStep);
```

## Writing a Plugin

### StepPlugin
```typescript
import type { StepPlugin } from "../plugins/plugin-interface";

const myPlugin: StepPlugin = {
  id: "my-plugin",
  name: "My Plugin",
  version: "1.0.0",
  stepType: "my-custom",
  createStep(definition) {
    return new MyCustomStep(definition);
  },
};

workflowPluginRegistry.registerStepPlugin(myPlugin);
```

### ActionPlugin
```typescript
const notifySlack: ActionPlugin = {
  id: "slack-notify",
  name: "Slack Notifier",
  version: "1.0.0",
  actionName: "notify-slack",
  async execute(context, payload) {
    // call Slack webhook
  },
};

workflowPluginRegistry.registerActionPlugin(notifySlack);
```

### ContextEnrichmentPlugin
```typescript
const enricher: ContextEnrichmentPlugin = {
  id: "project-enricher",
  name: "Project Enricher",
  version: "1.0.0",
  async enrich(context) {
    if (context.projectId) {
      const project = await projectService.getProject(context.projectId);
      return { ...context, project };
    }
    return context;
  },
};

workflowPluginRegistry.registerEnrichmentPlugin(enricher);
```

## Starting a Run

```typescript
// By definition ID
const run = await workflowEngineService.startRun("my-definition-id", {
  projectId: "abc123",
  variables: { env: "staging" },
});

// By workflow type (uses latest registered definition)
const runId = await workflowEngineService.startRunByType("validation", {
  projectId: "abc123",
});
```

## Controlling a Run

```typescript
await workflowEngineService.controlRun(runId, "pause");
await workflowEngineService.controlRun(runId, "resume");
await workflowEngineService.controlRun(runId, "cancel");

// Provide input for a waiting step
await workflowEngineService.provideInput(runId, {
  approved: true,
  approverNote: "Looks good",
});
```
