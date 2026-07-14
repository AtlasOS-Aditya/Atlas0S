import type { WorkflowPlugin, WorkflowContext, StepDefinition, StepResult } from "../types";
import type { WorkflowDefinitionData } from "../types";
import type { BaseStep } from "../steps/base-step";

// ============================================================
// Workflow Plugin Interfaces
// These interfaces define the extension points for Mission 7+.
// ============================================================

/** A plugin that contributes new step types. */
export interface StepPlugin extends WorkflowPlugin {
  stepType: string;
  createStep(definition: StepDefinition): BaseStep;
}

/** A plugin that contributes new workflow templates. */
export interface TemplatePlugin extends WorkflowPlugin {
  templates(): WorkflowDefinitionData[];
}

/** A plugin that contributes action handlers injected into workflow context.metadata.actions. */
export interface ActionPlugin extends WorkflowPlugin {
  actionName: string;
  execute(context: WorkflowContext, payload?: unknown): Promise<unknown>;
}

/** A plugin that enriches workflow context before a run starts. */
export interface ContextEnrichmentPlugin extends WorkflowPlugin {
  enrich(context: WorkflowContext): Promise<WorkflowContext>;
}

/** Plugin registry — collects all registered plugins. */
export class WorkflowPluginRegistry {
  private readonly stepPlugins = new Map<string, StepPlugin>();
  private readonly templatePlugins: TemplatePlugin[] = [];
  private readonly actionPlugins = new Map<string, ActionPlugin>();
  private readonly enrichmentPlugins: ContextEnrichmentPlugin[] = [];

  registerStepPlugin(plugin: StepPlugin): void {
    this.stepPlugins.set(plugin.stepType, plugin);
  }

  registerTemplatePlugin(plugin: TemplatePlugin): void {
    this.templatePlugins.push(plugin);
  }

  registerActionPlugin(plugin: ActionPlugin): void {
    this.actionPlugins.set(plugin.actionName, plugin);
  }

  registerEnrichmentPlugin(plugin: ContextEnrichmentPlugin): void {
    this.enrichmentPlugins.push(plugin);
  }

  getStepPlugin(type: string): StepPlugin | undefined {
    return this.stepPlugins.get(type);
  }

  getAllTemplates(): WorkflowDefinitionData[] {
    return this.templatePlugins.flatMap((p) => p.templates());
  }

  async runEnrichment(context: WorkflowContext): Promise<WorkflowContext> {
    let ctx = context;
    for (const plugin of this.enrichmentPlugins) {
      ctx = await plugin.enrich(ctx);
    }
    return ctx;
  }

  buildActionMap(): Record<string, (ctx: WorkflowContext, payload?: unknown) => Promise<unknown>> {
    const map: Record<string, (ctx: WorkflowContext, payload?: unknown) => Promise<unknown>> = {};
    for (const [name, plugin] of this.actionPlugins) {
      map[name] = (ctx, payload) => plugin.execute(ctx, payload);
    }
    return map;
  }
}

export const workflowPluginRegistry = new WorkflowPluginRegistry();
