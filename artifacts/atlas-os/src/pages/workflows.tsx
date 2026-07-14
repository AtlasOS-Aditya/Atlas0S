import { WorkflowDashboard } from "@/components/workflow/WorkflowDashboard";

export default function WorkflowsPage() {
  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-100">Workflows</h1>
        <p className="text-sm text-zinc-500 mt-1">
          Orchestrate and monitor platform operations across all projects.
        </p>
      </div>
      <WorkflowDashboard />
    </div>
  );
}
