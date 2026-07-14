import { useState, useEffect } from "react";
import { GitBranch, Plus, RefreshCw, Loader2, AlertCircle, Archive, Settings } from "lucide-react";
import { useRepositories } from "@/hooks/use-repositories";
import { useCredentials } from "@/hooks/use-credentials";
import { RepositoryCard } from "@/components/repositories/RepositoryCard";
import { RepositoryBrowserModal } from "@/components/repositories/RepositoryBrowserModal";
import { ProjectSettingsPanel } from "@/components/repositories/ProjectSettingsPanel";
import { useConnectRepository } from "@/hooks/use-repositories";
import { toast } from "sonner";

interface Project {
  id: string;
  name: string;
}

type ConnectMode = "github" | "zip" | null;

export default function RepositoriesPage() {
  const [showBrowser, setShowBrowser] = useState(false);
  const [connectMode, setConnectMode] = useState<ConnectMode>(null);
  const [selectedCredentialId, setSelectedCredentialId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [activeProjectId, setActiveProjectId] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeTab, setActiveTab] = useState<"repositories" | "settings">("repositories");

  const { data: repositories, isLoading, isError, error, refetch, isFetching } = useRepositories();
  const { data: credentials } = useCredentials();
  const connectRepository = useConnectRepository();

  useEffect(() => {
    fetch("/api/v1/projects")
      .then((r) => r.json())
      .then((j: { items?: Project[]; data?: Project[] }) => {
        const list = j.items ?? j.data ?? [];
        setProjects(list);
        if (list.length > 0) {
          setSelectedProjectId(list[0].id);
          setActiveProjectId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const githubCredentials = (credentials ?? []).filter((c) => c.provider === "github");

  function handleConnectZip() {
    if (!selectedProjectId) {
      toast.error("Select a project first");
      return;
    }
    connectRepository.mutate(
      { projectId: selectedProjectId, source: "zip" },
      {
        onSuccess: () => {
          toast.success("ZIP source connected");
          setConnectMode(null);
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  const activeProject = projects.find((p) => p.id === activeProjectId);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <GitBranch className="w-5 h-5 text-primary" />
            <h1 className="text-xl font-semibold">Repository Connector</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Connect GitHub repositories or ZIP uploads to your Atlas projects.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="p-2 rounded-lg border hover:bg-muted transition-colors text-muted-foreground disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => setConnectMode("github")}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Connect Repository
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b">
        {[
          { id: "repositories", label: "Repositories", icon: GitBranch },
          { id: "settings", label: "Project Settings", icon: Settings },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id as typeof activeTab)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${activeTab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Connect modal / inline form */}
      {connectMode && (
        <div className="border rounded-xl p-5 bg-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">Connect {connectMode === "github" ? "GitHub Repository" : "ZIP Upload"}</h3>
            <button onClick={() => setConnectMode(null)} className="text-xs text-muted-foreground hover:text-foreground">✕</button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Project</label>
              <select
                className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>

            {connectMode === "github" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">GitHub Credential</label>
                <select
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  value={selectedCredentialId}
                  onChange={(e) => setSelectedCredentialId(e.target.value)}
                >
                  <option value="">Select a GitHub token…</option>
                  {githubCredentials.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.hint})</option>
                  ))}
                </select>
                {githubCredentials.length === 0 && (
                  <p className="text-xs text-amber-400">No GitHub credentials found. Add one in the Vault first.</p>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            {connectMode === "github" ? (
              <button
                disabled={!selectedCredentialId || !selectedProjectId}
                onClick={() => {
                  if (selectedCredentialId && selectedProjectId) {
                    setShowBrowser(true);
                    setConnectMode(null);
                  }
                }}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                Browse Repositories →
              </button>
            ) : (
              <button
                disabled={!selectedProjectId || connectRepository.isPending}
                onClick={handleConnectZip}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {connectRepository.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <Archive className="w-3.5 h-3.5" />
                Connect ZIP Upload
              </button>
            )}
            <button
              onClick={() => setConnectMode(null)}
              className="px-4 py-2 border rounded-lg text-sm hover:bg-muted transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Repositories tab */}
      {activeTab === "repositories" && (
        <>
          {isLoading && (
            <div className="flex items-center justify-center h-32 gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading repositories…
            </div>
          )}

          {isError && (
            <div className="border border-red-500/30 rounded-lg p-4 flex items-start gap-3 bg-red-950/20">
              <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-red-300">{error instanceof Error ? error.message : "Failed to load repositories"}</p>
            </div>
          )}

          {!isLoading && !isError && repositories?.length === 0 && (
            <div className="border rounded-xl p-12 text-center">
              <GitBranch className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <h3 className="font-medium mb-1">No repositories connected</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Connect a GitHub repository or ZIP upload to link it to your Atlas project.
              </p>
              <button
                onClick={() => setConnectMode("github")}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                Connect First Repository
              </button>
            </div>
          )}

          {repositories && repositories.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {repositories.map((repo) => {
                const project = projects.find((p) => p.id === repo.projectId);
                return (
                  <RepositoryCard
                    key={repo.id}
                    repo={repo}
                    projectName={project?.name}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Settings tab */}
      {activeTab === "settings" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-muted-foreground">Project:</label>
            <select
              className="bg-background border rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
            >
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          {activeProjectId && activeProject && (
            <ProjectSettingsPanel
              projectId={activeProjectId}
              projectName={activeProject.name}
              repositories={repositories ?? []}
              credentials={credentials ?? []}
            />
          )}
        </div>
      )}

      {/* GitHub Browser Modal */}
      {showBrowser && selectedCredentialId && selectedProjectId && (
        <RepositoryBrowserModal
          credentialId={selectedCredentialId}
          projectId={selectedProjectId}
          onClose={() => setShowBrowser(false)}
          onConnected={() => {
            refetch();
          }}
        />
      )}
    </div>
  );
}
