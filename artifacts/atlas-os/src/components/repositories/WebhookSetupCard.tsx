/**
 * WebhookSetupCard
 *
 * Displays the GitHub webhook URL and lets the user generate (or rotate)
 * the webhook secret for the linked repository.  Once generated, the secret
 * is shown once so the user can paste it into GitHub › Settings › Webhooks.
 */
import { useState } from "react";
import { Webhook, Copy, RefreshCw, Eye, EyeOff, AlertCircle, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";
import { useGenerateWebhookSecret } from "@/hooks/use-repositories";
import type { Repository } from "@/types/repository";

interface Props {
  /** The linked GitHub repository (null if none is linked). */
  repository: Repository | null;
}

export function WebhookSetupCard({ repository }: Props) {
  const generate = useGenerateWebhookSecret();
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);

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
          </>
        )}
      </div>
    </div>
  );
}
