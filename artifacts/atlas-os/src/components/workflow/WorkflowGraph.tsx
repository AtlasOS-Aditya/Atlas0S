import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type Edge,
  MarkerType,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { WorkflowDefinition, WorkflowRun, StepStatus } from "@/types/workflow";

// ── Status colours ────────────────────────────────────────────────────────────

const NODE_BG: Record<string, string> = {
  pending:   "#27272a",
  running:   "rgba(234,112,10,0.18)",
  completed: "rgba(52,211,153,0.15)",
  failed:    "rgba(248,113,113,0.15)",
  skipped:   "#1c1c1e",
  retrying:  "rgba(251,191,36,0.15)",
  cancelled: "#1c1c1e",
  unknown:   "#27272a",
};
const NODE_BORDER: Record<string, string> = {
  pending:   "#3f3f46",
  running:   "#E8700A",
  completed: "#34d399",
  failed:    "#f87171",
  skipped:   "#3f3f46",
  retrying:  "#fbbf24",
  cancelled: "#3f3f46",
  unknown:   "#3f3f46",
};

const STEP_TYPE_ICONS: Record<string, string> = {
  action: "⚡", condition: "◀▶", decision: "🧠",
  input: "📝", approval: "✅", validation: "🔍",
  notification: "🔔", delay: "⏱", retry: "🔄", rollback: "↩",
};

function stepStatus(stepId: string, run?: WorkflowRun): string {
  if (!run) return "unknown";
  const sr = run.stepRuns.find((s) => s.stepId === stepId);
  return sr?.status ?? "pending";
}

interface WorkflowGraphProps {
  definition: WorkflowDefinition;
  run?: WorkflowRun;
}

export function WorkflowGraph({ definition, run }: WorkflowGraphProps) {
  const { nodes, edges } = useMemo(() => {
    const steps = definition.steps ?? [];
    const COL_W = 220;
    const ROW_H = 90;

    const nodes: Node[] = steps.map((step, i) => {
      const status = stepStatus(step.id, run);
      const sr = run?.stepRuns.find((s) => s.stepId === step.id);
      const durText = sr?.durationMs != null ? ` · ${sr.durationMs}ms` : "";
      const icon = STEP_TYPE_ICONS[step.type] ?? "•";

      return {
        id: step.id,
        position: { x: 40 + (i % 4) * COL_W, y: 40 + Math.floor(i / 4) * ROW_H },
        targetPosition: Position.Left,
        sourcePosition: Position.Right,
        data: { label: `${icon} ${step.name}${durText}` },
        style: {
          background: NODE_BG[status] ?? NODE_BG.unknown,
          border: `1px solid ${NODE_BORDER[status] ?? NODE_BORDER.unknown}`,
          borderRadius: 8,
          width: 196,
          fontSize: 12,
          color: "#e4e4e7",
          padding: "8px 10px",
          boxShadow: status === "running" ? `0 0 10px ${NODE_BORDER.running}44` : undefined,
        },
      };
    });

    // Edges: explicit dependsOn → fan-in; else sequential chain
    const edges: Edge[] = [];
    const added = new Set<string>();

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const srcs = step.dependsOn?.length ? step.dependsOn : i > 0 ? [steps[i - 1].id] : [];
      for (const src of srcs) {
        const eId = `${src}->${step.id}`;
        if (added.has(eId)) continue;
        added.add(eId);
        edges.push({
          id: eId,
          source: src,
          target: step.id,
          animated: stepStatus(src, run) === "running",
          markerEnd: { type: MarkerType.ArrowClosed, color: "#52525b" },
          style: { stroke: "#52525b", strokeWidth: 1.5 },
        });
      }
    }

    return { nodes, edges };
  }, [definition, run]);

  if (!definition.steps || definition.steps.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-zinc-500 text-sm rounded-lg border border-zinc-800 border-dashed">
        No steps defined in this template yet — steps are added in future missions.
      </div>
    );
  }

  const height = Math.max(200, 100 + Math.ceil(definition.steps.length / 4) * 90);

  return (
    <div style={{ height }} className="rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        zoomOnScroll
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#3f3f46" gap={20} size={1} />
        <Controls
          showInteractive={false}
          className="[&>button]:bg-zinc-800 [&>button]:border-zinc-700 [&>button]:text-zinc-300"
        />
      </ReactFlow>
    </div>
  );
}
