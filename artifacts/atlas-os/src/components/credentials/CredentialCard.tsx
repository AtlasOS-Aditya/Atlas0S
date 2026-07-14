import { useState } from "react";
import { Shield, Trash2, RefreshCw, Edit2, Check, X, Loader2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import type { Credential, CredentialProvider } from "@/types/credential";
import {
  PROVIDER_LABELS,
  PROVIDER_DESCRIPTIONS,
  STATUS_BG,
} from "@/types/credential";
import { useDeleteCredential, useTestCredential, useUpdateCredential } from "@/hooks/use-credentials";

const PROVIDER_ICONS: Record<CredentialProvider, string> = {
  github: "⬡",
  vercel: "▲",
  render: "◆",
  neon: "✦",
};

interface Props {
  credential: Credential;
}

export function CredentialCard({ credential }: Props) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(credential.name);
  const [editValue, setEditValue] = useState("");
  const [showValue, setShowValue] = useState(false);

  const deleteCredential = useDeleteCredential();
  const testCredential = useTestCredential();
  const updateCredential = useUpdateCredential();

  const isTesting = testCredential.isPending && testCredential.variables === credential.id;
  const isDeleting = deleteCredential.isPending && deleteCredential.variables === credential.id;

  function handleDelete() {
    if (!confirm(`Delete "${credential.name}"? This cannot be undone.`)) return;
    deleteCredential.mutate(credential.id, {
      onSuccess: () => toast.success("Credential deleted"),
      onError: (e) => toast.error(e.message),
    });
  }

  function handleTest() {
    testCredential.mutate(credential.id, {
      onSuccess: (data) => {
        if (data.success) {
          toast.success(data.message + (data.username ? ` (${data.username})` : ""));
        } else {
          toast.error(data.message);
        }
      },
      onError: (e) => toast.error(e.message),
    });
  }

  function handleSaveEdit() {
    updateCredential.mutate(
      { id: credential.id, name: editName, value: editValue || undefined },
      {
        onSuccess: () => {
          toast.success("Credential updated");
          setEditing(false);
          setEditValue("");
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <div className="border rounded-lg bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
        <div className="flex items-center gap-3">
          <span className="text-lg font-mono text-primary">{PROVIDER_ICONS[credential.provider]}</span>
          <div>
            {editing ? (
              <input
                className="bg-background border rounded px-2 py-0.5 text-sm font-medium w-48"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                autoFocus
              />
            ) : (
              <p className="text-sm font-medium">{credential.name}</p>
            )}
            <p className="text-xs text-muted-foreground">{PROVIDER_LABELS[credential.provider]}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded-full font-mono ${STATUS_BG[credential.status]}`}>
            {credential.status}
          </span>
          {!editing && (
            <>
              <button
                onClick={() => setEditing(true)}
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="Edit"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleTest}
                disabled={isTesting}
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                title="Test connection"
              >
                {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="p-1.5 rounded hover:bg-red-900/30 text-muted-foreground hover:text-red-400 transition-colors disabled:opacity-50"
                title="Delete"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            </>
          )}
          {editing && (
            <>
              <button
                onClick={handleSaveEdit}
                disabled={updateCredential.isPending}
                className="p-1.5 rounded hover:bg-green-900/30 text-green-400 transition-colors disabled:opacity-50"
                title="Save"
              >
                {updateCredential.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => { setEditing(false); setEditValue(""); setEditName(credential.name); }}
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-3">
        <p className="text-xs text-muted-foreground">{PROVIDER_DESCRIPTIONS[credential.provider]}</p>

        {/* Token hint / edit field */}
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          {editing ? (
            <div className="flex-1 flex items-center gap-2">
              <input
                type={showValue ? "text" : "password"}
                placeholder="Paste new token (leave blank to keep current)"
                className="flex-1 bg-background border rounded px-2 py-1 text-xs font-mono"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
              />
              <button onClick={() => setShowValue(!showValue)} className="text-muted-foreground hover:text-foreground">
                {showValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          ) : (
            <span className="text-xs font-mono text-muted-foreground">
              {credential.hint ?? "••••••••••••"}
            </span>
          )}
        </div>

        {/* Test result message */}
        {credential.testMessage && (
          <div className={`text-xs px-2 py-1.5 rounded font-mono ${credential.status === "valid" ? "bg-green-900/20 text-green-300" : credential.status === "invalid" ? "bg-red-900/20 text-red-300" : "bg-muted text-muted-foreground"}`}>
            {credential.testMessage}
          </div>
        )}

        {credential.lastTestedAt && (
          <p className="text-xs text-muted-foreground">
            Last tested: {new Date(credential.lastTestedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
