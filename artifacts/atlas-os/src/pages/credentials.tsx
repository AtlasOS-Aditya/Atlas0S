import { useState } from "react";
import { Shield, Plus, RefreshCw, Loader2, AlertCircle } from "lucide-react";
import { useCredentials } from "@/hooks/use-credentials";
import { CredentialCard } from "@/components/credentials/CredentialCard";
import { AddCredentialModal } from "@/components/credentials/AddCredentialModal";
import type { CredentialProvider } from "@/types/credential";
import { PROVIDER_LABELS } from "@/types/credential";

const PROVIDER_ORDER: CredentialProvider[] = ["github", "vercel", "render", "neon"];

export default function CredentialsPage() {
  const [showAdd, setShowAdd] = useState(false);
  const { data: credentials, isLoading, isError, error, refetch, isFetching } = useCredentials();

  const grouped = PROVIDER_ORDER.reduce<Record<string, typeof credentials>>((acc, provider) => {
    acc[provider] = (credentials ?? []).filter((c) => c.provider === provider);
    return acc;
  }, {});

  const totalValid = (credentials ?? []).filter((c) => c.status === "valid").length;
  const totalInvalid = (credentials ?? []).filter((c) => c.status === "invalid").length;
  const totalUntested = (credentials ?? []).filter((c) => c.status === "untested").length;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="w-5 h-5 text-primary" />
            <h1 className="text-xl font-semibold">Credential Vault</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Store encrypted tokens and API keys for deployment providers. Values are encrypted at rest and never exposed.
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
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Credential
          </button>
        </div>
      </div>

      {/* Stats */}
      {credentials && credentials.length > 0 && (
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Total", value: credentials.length, color: "text-foreground" },
            { label: "Valid", value: totalValid, color: "text-green-400" },
            { label: "Invalid", value: totalInvalid, color: "text-red-400" },
            { label: "Untested", value: totalUntested, color: "text-zinc-400" },
          ].map((s) => (
            <div key={s.label} className="border rounded-lg px-4 py-3 bg-card">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-2xl font-bold font-mono mt-0.5 ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center h-32 gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading credentials…
        </div>
      )}

      {/* Error */}
      {isError && (
        <div className="border border-red-500/30 rounded-lg p-4 flex items-start gap-3 bg-red-950/20">
          <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-300">{error instanceof Error ? error.message : "Failed to load credentials"}</p>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !isError && credentials?.length === 0 && (
        <div className="border rounded-xl p-12 text-center">
          <Shield className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h3 className="font-medium mb-1">No credentials stored</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Add your GitHub, Vercel, Render, or Neon API tokens to prepare for deployment.
          </p>
          <button
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            Add First Credential
          </button>
        </div>
      )}

      {/* Grouped by provider */}
      {credentials && credentials.length > 0 && (
        <div className="space-y-8">
          {PROVIDER_ORDER.map((provider) => {
            const group = grouped[provider];
            if (!group || group.length === 0) return null;
            return (
              <div key={provider}>
                <div className="flex items-center gap-2 mb-3">
                  <h2 className="text-sm font-semibold">{PROVIDER_LABELS[provider]}</h2>
                  <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full font-mono">
                    {group.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {group.map((cred) => (
                    <CredentialCard key={cred.id} credential={cred} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && <AddCredentialModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}
