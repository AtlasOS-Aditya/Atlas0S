import { WorkflowBuilder } from "../workflow-builder";
import type { WorkflowDefinitionData } from "../types";

// ============================================================
// 10 built-in workflow templates (empty — no steps yet).
// Steps will be added as Atlas services mature (M7+).
// ============================================================

export const WORKFLOW_TEMPLATES: WorkflowDefinitionData[] = [
  WorkflowBuilder
    .create("Project Analysis Workflow", "project_analysis", "tpl-project-analysis")
    .withDescription("Orchestrates full project analysis: ZIP extraction → intelligence → knowledge graph.")
    .withVersion(1)
    .withTags("analysis", "intelligence", "automatic")
    .build(),

  WorkflowBuilder
    .create("AI Context Workflow", "ai_context", "tpl-ai-context")
    .withDescription("Builds AI context from intelligence and knowledge graph results.")
    .withVersion(1)
    .withTags("ai", "context", "automatic")
    .build(),

  WorkflowBuilder
    .create("Decision Workflow", "decision", "tpl-decision")
    .withDescription("Runs the decision engine on a built AI context to produce recommendations.")
    .withVersion(1)
    .withTags("ai", "decision", "automatic")
    .build(),

  WorkflowBuilder
    .create("Smart Question Workflow", "smart_question", "tpl-smart-question")
    .withDescription("Generates contextual smart questions for a project (Mission 7).")
    .withVersion(1)
    .withTags("ai", "questions", "mission-7")
    .build(),

  WorkflowBuilder
    .create("Deployment Planning Workflow", "deployment_planning", "tpl-deployment-planning")
    .withDescription("Produces a deployment plan based on project analysis and decision results.")
    .withVersion(1)
    .withTags("deployment", "planning")
    .build(),

  WorkflowBuilder
    .create("Deployment Workflow", "deployment", "tpl-deployment")
    .withDescription("Executes a deployment plan with approval gate and rollback support.")
    .withVersion(1)
    .withTags("deployment", "approval")
    .build(),

  WorkflowBuilder
    .create("Validation Workflow", "validation", "tpl-validation")
    .withDescription("Validates project configuration, dependencies, and environment variables.")
    .withVersion(1)
    .withTags("validation", "quality")
    .build(),

  WorkflowBuilder
    .create("Monitoring Workflow", "monitoring", "tpl-monitoring")
    .withDescription("Periodic health checks and alerting for a deployed project.")
    .withVersion(1)
    .withTags("monitoring", "health")
    .build(),

  WorkflowBuilder
    .create("Cost Optimization Workflow", "cost_optimization", "tpl-cost-optimization")
    .withDescription("Analyses resource usage and produces cost reduction recommendations.")
    .withVersion(1)
    .withTags("cost", "optimization")
    .build(),

  WorkflowBuilder
    .create("Migration Workflow", "migration", "tpl-migration")
    .withDescription("Coordinates database and infrastructure migrations with validation and rollback.")
    .withVersion(1)
    .withTags("migration", "database", "approval")
    .build(),
];
