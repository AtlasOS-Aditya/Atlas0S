import { useEffect, useState } from "react";
import { DeploymentPlanDashboard } from "@/components/deployment-plan/DeploymentPlanDashboard";

interface Project {
  id: string;
  name: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function DeploymentPlanPage() {
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    fetch(`${BASE}/api/v1/projects`)
      .then((r) => r.json())
      .then((j) =>
        setProjects((j.items ?? j.data ?? []).map((p: any) => ({ id: p.id, name: p.name })))
      )
      .catch(() => setProjects([]));
  }, []);

  return (
    <div className="p-6 h-full flex flex-col">
      <DeploymentPlanDashboard projects={projects} />
    </div>
  );
}
