import { useState, useEffect } from "react";
import { Settings, GitBranch, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { Repository } from "@/types/repository";
import type { Credential } from "@/types/credential";
import { PROVIDER_LABELS } from "@/types/credential";
import { useProjectSettings, useUpdateProjectSettings } from "@/hooks/use-repositories";

const DEPLOYMENT_TARGETS = [
  { value: "", label: "Not configured" },
  { value: "vercel", label: "Vercel" },
  { value: "render", label: "Render" },
  { value: "railway", label: "Railway" },
  { value: "fly", label: "Fly.io" },
  { value: "netlify", label: "Netlify" },
];

interface Props {
  projectId: string;
  projectName: string;
  repositories: Repository[];
  credentials: Credential[];
}

export function ProjectSettingsPanel({ projectId, projectName, repositories, credentials }: Props) {
  const { data, isLoading } = useProjectSettings(projectId);
  const update = useUpdateProjectSettings();

  const [repositoryId, setRepositoryId] = useState<string>("");
  const [branch, setBranch] = useState<string>("");
  const [deploymentTarget, setDeploymentTarget] = useState<string>("");
  const [credentialId, setCredentialId] = useState<string>("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data?.settings) {
      setRepositoryId(data.settings.repositoryId ?? "");
      setBranch(data.settings.branch ?? "");
      setDeploymentTarget(data.settings.deploymentTarget ?? "");
      setCredentialId(data.settings.credentialId ?? "");
    }
  }, [data]);

  function handleChange(setter: (v: string) => void) {
    return (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
      setter(e.target.value);
      setDirty(true);
    };
  }

  function handleSave() {
    update.mutate(
      {
        projectId,
        repositoryId: repositoryId || null,
        branch: branch || null,
        deploymentTarget: deploymentTarget || null,
        credentialId: credentialId || null,
      },
      {
        onSuccess: () => {
          toast.success("Project settings saved");
          setDirty(false);
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-24 gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading settings…
      </div>
    );
  }

  return (
    <div className="border rounded-lg bg-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-primary" />
          <div>
            <p className="text-sm font-medium">Project Settings</p>
            <p className="text-xs text-muted-foreground">{projectName}</p>
          </div>
        </div>
        {dirty && (
          <button
            onClick={handleSave}
            disabled={update.isPending}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {update.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            Save
          </button>
        )}
      </div>

      <div className="p-4 grid grid-cols-2 gap-4">
        {/* Repository */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Repository</label>
          <select
            className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={repositoryId}
            onChange={handleChange(setRepositoryId)}
          >
            <option value="">Not linked</option>
            {repositories.map((r) => (
              <option key={r.id} value={r.id}>
                {r.source === "github"
                  ? `${r.repoOwner}/${r.repoName}`
                  : "ZIP Upload"}
              </option>
            ))}
          </select>
        </div>

        {/* Branch */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Branch</label>
          <div className="relative">
            <GitBranch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="main"
              className="w-full bg-background border rounded pl-8 pr-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              value={branch}
              onChange={handleChange(setBranch)}
            />
          </div>
        </div>

        {/* Deployment Target */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Deployment Target</label>
          <select
            className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={deploymentTarget}
            onChange={handleChange(setDeploymentTarget)}
          >
            {DEPLOYMENT_TARGETS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        {/* Credential Set */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Credential Set</label>
          <select
            className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={credentialId}
            onChange={handleChange(setCredentialId)}
          >
            <option value="">None</option>
            {credentials.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({PROVIDER_LABELS[c.provider]})
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
