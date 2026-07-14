import { GitBranch, Lock, Trash2, ExternalLink, Loader2, GitCommit } from "lucide-react";
import { toast } from "sonner";
import type { Repository } from "@/types/repository";
import { SOURCE_LABELS, STATUS_BG } from "@/types/repository";
import { useDisconnectRepository } from "@/hooks/use-repositories";

interface Props {
  repo: Repository;
  projectName?: string;
}

export function RepositoryCard({ repo, projectName }: Props) {
  const disconnect = useDisconnectRepository();

  function handleDisconnect() {
    if (!confirm(`Disconnect repository "${repo.repoName ?? "ZIP"}"? This will not delete your code.`)) return;
    disconnect.mutate(repo.id, {
      onSuccess: () => toast.success("Repository disconnected"),
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <div className="border rounded-lg bg-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
        <div className="flex items-center gap-3">
          <GitBranch className="w-4 h-4 text-primary" />
          <div>
            <div className="flex items-center gap-1.5">
              {repo.isPrivate && <Lock className="w-3 h-3 text-muted-foreground" />}
              <p className="text-sm font-medium">
                {repo.source === "github"
                  ? `${repo.repoOwner}/${repo.repoName}`
                  : "ZIP Upload"}
              </p>
            </div>
            {projectName && (
              <p className="text-xs text-muted-foreground">Project: {projectName}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded-full font-mono ${STATUS_BG[repo.status]}`}>
            {repo.status}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
            {SOURCE_LABELS[repo.source]}
          </span>
          {repo.repoUrl && (
            <a
              href={repo.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="View on GitHub"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            onClick={handleDisconnect}
            disabled={disconnect.isPending && disconnect.variables === repo.id}
            className="p-1.5 rounded hover:bg-red-900/30 text-muted-foreground hover:text-red-400 transition-colors disabled:opacity-50"
            title="Disconnect"
          >
            {disconnect.isPending && disconnect.variables === repo.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      <div className="px-4 py-3 grid grid-cols-2 gap-3">
        {repo.branch && (
          <div>
            <p className="text-xs text-muted-foreground mb-0.5">Branch</p>
            <div className="flex items-center gap-1.5">
              <GitCommit className="w-3 h-3 text-muted-foreground" />
              <span className="text-xs font-mono">{repo.branch}</span>
            </div>
          </div>
        )}
        {repo.defaultBranch && (
          <div>
            <p className="text-xs text-muted-foreground mb-0.5">Default Branch</p>
            <span className="text-xs font-mono">{repo.defaultBranch}</span>
          </div>
        )}
        {repo.description && (
          <div className="col-span-2">
            <p className="text-xs text-muted-foreground mb-0.5">Description</p>
            <p className="text-xs line-clamp-2">{repo.description}</p>
          </div>
        )}
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Connected</p>
          <p className="text-xs">{new Date(repo.connectedAt).toLocaleDateString()}</p>
        </div>
      </div>
    </div>
  );
}
