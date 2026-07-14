import { useState } from "react";
import { X, Search, GitBranch, Lock, Star, Loader2, RefreshCw, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { GitHubRepo, GitHubBranch } from "@/types/repository";
import { useBrowseGitHub, useBranches, useConnectRepository } from "@/hooks/use-repositories";

interface Props {
  credentialId: string;
  projectId: string;
  onClose: () => void;
  onConnected: () => void;
}

export function RepositoryBrowserModal({ credentialId, projectId, onClose, onConnected }: Props) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [selectedBranch, setSelectedBranch] = useState("");

  const { data, isLoading, isError, error, refetch } = useBrowseGitHub(
    credentialId,
    debouncedQuery,
    page,
  );

  const { data: branches, isLoading: branchesLoading } = useBranches(
    selectedRepo ? credentialId : null,
    selectedRepo?.owner.login ?? null,
    selectedRepo?.name ?? null,
  );

  const connectRepository = useConnectRepository();

  // Debounce search
  let debounceTimer: ReturnType<typeof setTimeout>;
  function handleSearch(val: string) {
    setQuery(val);
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      setDebouncedQuery(val);
      setPage(1);
    }, 400);
  }

  function handleSelectRepo(repo: GitHubRepo) {
    setSelectedRepo(repo);
    setSelectedBranch(repo.default_branch);
  }

  function handleConnect() {
    if (!selectedRepo) return;
    connectRepository.mutate(
      {
        projectId,
        source: "github",
        credentialId,
        repoOwner: selectedRepo.owner.login,
        repoName: selectedRepo.name,
        branch: selectedBranch || selectedRepo.default_branch,
      },
      {
        onSuccess: () => {
          toast.success(`Connected ${selectedRepo.full_name}`);
          onConnected();
          onClose();
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  const repos = data?.repos ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-card border rounded-xl shadow-2xl w-full max-w-2xl mx-4 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Browse GitHub Repositories</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Refresh"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-panel layout when repo selected */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left: repo list */}
          <div className="flex-1 flex flex-col overflow-hidden border-r">
            {/* Search */}
            <div className="p-3 border-b flex-shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search repositories..."
                  className="w-full bg-background border rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Repo list */}
            <div className="flex-1 overflow-y-auto">
              {isLoading && (
                <div className="flex items-center justify-center h-32 gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading repositories…
                </div>
              )}
              {isError && (
                <div className="p-4 text-sm text-red-400">
                  {error instanceof Error ? error.message : "Failed to load repositories"}
                </div>
              )}
              {!isLoading && repos.length === 0 && (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No repositories found
                </div>
              )}
              {repos.map((repo) => (
                <button
                  key={repo.id}
                  onClick={() => handleSelectRepo(repo)}
                  className={`w-full text-left px-4 py-3 border-b hover:bg-muted/50 transition-colors ${selectedRepo?.id === repo.id ? "bg-primary/10 border-l-2 border-l-primary" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {repo.private && <Lock className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
                        <span className="text-sm font-medium truncate">{repo.name}</span>
                      </div>
                      {repo.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{repo.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {repo.language && (
                        <span className="text-xs text-muted-foreground">{repo.language}</span>
                      )}
                      <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                        <Star className="w-3 h-3" />{repo.stargazers_count}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Pagination */}
            {repos.length === 30 || page > 1 ? (
              <div className="flex items-center justify-between p-3 border-t flex-shrink-0">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
                >
                  ← Prev
                </button>
                <span className="text-xs text-muted-foreground font-mono">Page {page}</span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={repos.length < 30}
                  className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
                >
                  Next →
                </button>
              </div>
            ) : null}
          </div>

          {/* Right: selected repo details + branch picker */}
          <div className="w-64 flex-shrink-0 flex flex-col">
            {selectedRepo ? (
              <div className="p-4 flex flex-col gap-4 flex-1">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    {selectedRepo.private && <Lock className="w-3 h-3 text-muted-foreground" />}
                    <p className="font-medium text-sm">{selectedRepo.name}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{selectedRepo.owner.login}</p>
                  {selectedRepo.description && (
                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{selectedRepo.description}</p>
                  )}
                  <a
                    href={selectedRepo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary mt-2 hover:underline"
                  >
                    View on GitHub <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* Branch selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Branch</label>
                  {branchesLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                    </div>
                  ) : (
                    <select
                      className="w-full bg-background border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                      value={selectedBranch}
                      onChange={(e) => setSelectedBranch(e.target.value)}
                    >
                      {(branches ?? []).map((b: GitHubBranch) => (
                        <option key={b.name} value={b.name}>{b.name}{b.protected ? " 🔒" : ""}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="mt-auto space-y-2">
                  <button
                    onClick={handleConnect}
                    disabled={connectRepository.isPending}
                    className="w-full px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {connectRepository.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Connect Repository
                  </button>
                  <button
                    onClick={() => setSelectedRepo(null)}
                    className="w-full px-3 py-2 border rounded-lg text-sm hover:bg-muted transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center p-4">
                <p className="text-xs text-muted-foreground text-center">Select a repository to see details and choose a branch</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
