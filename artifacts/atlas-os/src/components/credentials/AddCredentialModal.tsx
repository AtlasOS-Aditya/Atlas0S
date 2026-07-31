import { useState } from "react";
import { X, Eye, EyeOff, Loader2, Plus, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { CredentialProvider } from "@/types/credential";
import { PROVIDER_LABELS, PROVIDER_DESCRIPTIONS, PROVIDER_TOKEN_URLS, PROVIDER_TOKEN_LABELS } from "@/types/credential";
import { useCreateCredential } from "@/hooks/use-credentials";

const PROVIDERS: CredentialProvider[] = ["github", "vercel", "render", "neon"];

interface Props {
  onClose: () => void;
}

export function AddCredentialModal({ onClose }: Props) {
  const [provider, setProvider] = useState<CredentialProvider>("github");
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [showValue, setShowValue] = useState(false);

  const createCredential = useCreateCredential();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !value.trim()) {
      toast.error("Name and token value are required");
      return;
    }
    createCredential.mutate(
      { name: name.trim(), provider, value: value.trim() },
      {
        onSuccess: () => {
          toast.success("Credential saved successfully");
          onClose();
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-card border rounded-xl shadow-2xl w-full max-w-md mx-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Add Credential</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Provider selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Provider</label>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`text-left px-3 py-2 rounded-lg border text-sm transition-colors ${provider === p ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:border-muted-foreground"}`}
                >
                  <p className="font-medium">{PROVIDER_LABELS[p]}</p>
                </button>
              ))}
            </div>
            <div className="flex items-start justify-between mt-1">
              <p className="text-xs text-muted-foreground">{PROVIDER_DESCRIPTIONS[provider]}</p>
              <a
                href={PROVIDER_TOKEN_URLS[provider]}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline flex items-center gap-0.5 whitespace-nowrap ml-3 flex-shrink-0"
              >
                {PROVIDER_TOKEN_LABELS[provider]}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Label</label>
            <input
              type="text"
              placeholder={`My ${PROVIDER_LABELS[provider]} Token`}
              className="w-full bg-background border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          {/* Value */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Token / API Key</label>
            <div className="relative">
              <input
                type={showValue ? "text" : "password"}
                placeholder={
                  provider === "neon"
                    ? "neon_key_… or neon_key_…|org:org-abc123"
                    : "Paste your token here"
                }
                className="w-full bg-background border rounded-lg px-3 py-2 pr-10 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowValue(!showValue)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showValue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {provider === "neon" ? (
              <p className="text-xs text-muted-foreground">
                Stored encrypted.{" "}
                <span className="text-yellow-400/80">
                  Organization key?
                </span>{" "}
                Append <code className="font-mono bg-muted px-1 rounded">|org:org-abc123</code> — find your org ID at{" "}
                <a
                  href="https://console.neon.tech/app/settings/organization"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  Neon → Organization Settings
                </a>.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Stored encrypted. The raw value is never exposed in the UI.
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg border text-sm hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCredential.isPending}
              className="flex-1 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {createCredential.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Credential
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
