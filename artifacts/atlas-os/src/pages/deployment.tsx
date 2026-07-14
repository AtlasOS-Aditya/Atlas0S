import { useEffect, useState } from "react";
import { DeploymentDashboard } from "@/components/deployment/DeploymentDashboard";

interface Project { id: string; name: string }

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function DeploymentPage() {
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    fetch(`${BASE}/api/v1/projects`)
      .then(r => r.json())
      .then(j => setProjects((j.items ?? j.data ?? []).map((p: any) => ({ id: p.id, name: p.name }))))
      .catch(() => {/* ignore */});
  }, []);

  return (
    <div className="flex flex-col h-full p-6 gap-1">
      <div className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-white">Deployment Readiness</h1>
        <p className="text-zinc-400 text-sm mt-1">
          Analyze your project, answer smart questions, and track exactly what's needed before deployment.
        </p>
      </div>
      <div className="flex-1 min-h-0 mt-4">
        <DeploymentDashboard projects={projects} />
      </div>
    </div>
  );
}
