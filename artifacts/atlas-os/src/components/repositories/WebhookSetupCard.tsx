/**
 * WebhookSetupCard
 *
 * Displays the GitHub webhook URL and lets the user generate (or rotate)
 * the webhook secret for the linked repository.  Once generated, the secret
 * is shown once so the user can paste it into GitHub › Settings › Webhooks.
 *
 * A delivery log section shows the last 10 incoming webhook deliveries so
 * users can confirm the integration is working without leaving Atlas OS.
 */
import { useState } from "react";
import {
  Webhook,
  Copy,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Info,
  XCircle,
  MinusCircle,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { useGenerateWebhookSecret, useWebhookDeliveries } from "@/hooks/use-repositories";
import type { Repository } from "@/types/repository";
import type { WebhookDelivery } from "@/hooks/use-repositories";

interface Props {
  /** The linked GitHub repository (null if none is linked). */
  repository: Repository | null;
}

// ─── Delivery log helpers ─────────────────────────────────────────────────────

function statusBadge(status: WebhookDelivery["status"]) {
  if (status === "accepted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-500/10 border border-green-500/20 px-2 py-0.5 text-xs font-medium text-green-600 dark:text-green-400">
        <CheckCircle2 className="w-3 h-3" />
        accepted
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 border border-red-500/20 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
        <XCircle className="w-3 h-3" />
        rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted border px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <MinusCircle className="w-3 h-3" />
      ignored
    </span>
  );
}

function formatRelative(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function shortRef(ref: string | null): string {
  if (!ref) return "—";
  return ref.replace(/^refs\/heads\//, "");
}

// ─── Component ────────────────────────────────────────────────────────────────

export function WebhookSetupCard({ repository }: Props) {
  const generate = useGenerateWebhookSecret();
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  const deliveries = useWebhookDeliveries(repository?.id ?? null);

  const webhookUrl = `${window.location.origin}/api/v1/webhooks/github`;
  const isGitHub = repository?.source === "github";

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`));
  }

  function handleGenerate() {
    if (!repository) return;
    const label = revealedSecret ? "Rotate" : "Generate";
    if (
      revealedSecret &&
      !window.confirm(
        "Rotating the secret will invalidate the current one. You'll need to update it in GitHub too. Continue?",
      )
    ) {
      return;
    }

    generate.mutate(repository.id, {
      onSuccess: (data) => {
        setRevealedSecret(data.webhookSecret);
        setShowSecret(true);
        toast.success(`Webhook secret ${label.toLowerCase()}d. Copy it now — it won't be shown again.`);
      },
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <div className="border rounded-lg bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b bg-muted/30">
        <Webhook className="w-4 h-4 text-primary" />
        <div>
          <p className="text-sm font-medium">GitHub Webhook</p>
          <p className="text-xs text-muted-foreground">
            Get instant analysis when commits are pushed
          </p>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {!isGitHub ? (
          <div className="flex items-start gap-2 text-sm text-muted-foreground bg-muted/40 rounded p-3">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Link a GitHub repository in the settings above to enable webhook-based
              real-time analysis.
            </span>
          </div>
        ) : (
          <>
            {/* How it works */}
            <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/40 rounded p-3">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Add this webhook in your GitHub repo under{" "}
                <strong>Settings → Webhooks → Add webhook</strong>. Set the{" "}
                <em>Content type</em> to <code>application/json</code> and choose{" "}
                <em>Just the push event</em>.
              </span>
            </div>

            {/* Webhook URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Payload URL
              </label>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-muted/60 border rounded px-3 py-2 text-xs font-mono truncate select-all">
                  {webhookUrl}
                </code>
                <button
                  onClick={() => copyToClipboard(webhookUrl, "Webhook URL")}
                  className="p-2 rounded border hover:bg-muted/60 transition-colors shrink-0"
                  title="Copy URL"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Webhook Secret */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Secret
              </label>

              {revealedSecret ? (
                <>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-muted/60 border rounded px-3 py-2 text-xs font-mono truncate select-all">
                      {showSecret ? revealedSecret : "•".repeat(32)}
                    </code>
                    <button
                      onClick={() => setShowSecret((s) => !s)}
                      className="p-2 rounded border hover:bg-muted/60 transition-colors shrink-0"
                      title={showSecret ? "Hide" : "Reveal"}
                    >
                      {showSecret ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => copyToClipboard(revealedSecret, "Webhook secret")}
                      className="p-2 rounded border hover:bg-muted/60 transition-colors shrink-0"
                      title="Copy secret"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-amber-500">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Copy and save this secret now — it won't be shown again.
                  </div>
                </>
              ) : repository.hasWebhookSecret ? (
                <div className="flex items-center gap-1.5 text-xs text-green-500 bg-green-500/10 rounded px-3 py-2 border border-green-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Webhook secret is configured. Use <em>Rotate secret</em> to generate a new one.
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded px-3 py-2 border">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  No secret set. Click <strong>Generate secret</strong> below.
                </div>
              )}
            </div>

            {/* Generate / Rotate button */}
            <button
              onClick={handleGenerate}
              disabled={generate.isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {generate.isPending ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              {repository.hasWebhookSecret || revealedSecret ? "Rotate secret" : "Generate secret"}
            </button>

            {/* ── Delivery Log ── */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Recent deliveries
                </p>
                {deliveries.isFetching && !deliveries.isLoading && (
                  <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />
                )}
              </div>

              {deliveries.isLoading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Loading deliveries…
                </div>
              ) : deliveries.isError ? (
                <div className="flex items-center gap-1.5 text-xs text-destructive py-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Could not load delivery log.
                </div>
              ) : !deliveries.data || deliveries.data.length === 0 ? (
                <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/40 rounded px-3 py-2.5 border">
                  <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    No deliveries yet. Push a commit to your tracked branch and it will appear here.
                  </span>
                </div>
              ) : (
                <>
                  <div className="rounded border overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/40 border-b">
                          <th className="text-left px-3 py-2 font-medium text-muted-foreground">Status</th>
                          <th className="text-left px-3 py-2 font-medium text-muted-foreground">Branch</th>
                          <th className="text-left px-3 py-2 font-medium text-muted-foreground hidden sm:table-cell">Reason</th>
                          <th className="text-right px-3 py-2 font-medium text-muted-foreground">When</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {deliveries.data.map((d) => (
                          <tr key={d.id} className="hover:bg-muted/20 transition-colors">
                            <td className="px-3 py-2">{statusBadge(d.status)}</td>
                            <td className="px-3 py-2 font-mono text-muted-foreground truncate max-w-[120px]">
                              {shortRef(d.ref)}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground hidden sm:table-cell truncate max-w-[220px]" title={d.reason}>
                              {d.reason}
                            </td>
                            <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">
                              {formatRelative(d.receivedAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {deliveries.data[0].status === "rejected" && repository.hasWebhookSecret && (
                    <div className="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-3 py-2">
                      <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>
                        If you just rotated the secret, make sure you've pasted the new value into GitHub.
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
