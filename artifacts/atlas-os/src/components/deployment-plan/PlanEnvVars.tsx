import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, AlertTriangle, CheckCircle2, Plus } from "lucide-react";
import type { EnvVarItem } from "@/types/deployment-plan";
import { cn } from "@/lib/utils";

interface Props {
  envVars: EnvVarItem[];
}

export function PlanEnvVars({ envVars }: Props) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [values, setValues] = useState<Record<string, string>>({});

  const required = envVars.filter((v) => v.category === "required");
  const optional = envVars.filter((v) => v.category === "optional");
  const missing = envVars.filter((v) => v.missing);

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-foreground/80 uppercase tracking-wider">
            Environment Variables
          </CardTitle>
          <div className="flex items-center gap-2">
            {missing.length > 0 && (
              <Badge variant="outline" className="text-xs text-orange-400 border-orange-400/30">
                {missing.length} missing
              </Badge>
            )}
            <Badge variant="outline" className="text-xs">
              {envVars.length} total
            </Badge>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Enter values for missing variables. Sensitive values are never stored in Atlas OS.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Missing banner */}
        {missing.length > 0 && (
          <div className="rounded-md border border-orange-400/20 bg-orange-400/5 p-3">
            <p className="text-xs font-medium text-orange-400 flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {missing.length} variable{missing.length > 1 ? "s" : ""} need to be configured
            </p>
            <p className="text-xs text-muted-foreground">
              Add these to your hosting provider's environment variable settings before deploying.
            </p>
          </div>
        )}

        {/* Required */}
        {required.length > 0 && (
          <Section title="Required" count={required.length}>
            {required.map((v) => (
              <EnvVarRow
                key={v.name}
                item={v}
                value={values[v.name] ?? ""}
                revealed={revealed.has(v.name)}
                onToggleReveal={() =>
                  setRevealed((p) => {
                    const n = new Set(p);
                    n.has(v.name) ? n.delete(v.name) : n.add(v.name);
                    return n;
                  })
                }
                onChange={(val) => setValues((p) => ({ ...p, [v.name]: val }))}
              />
            ))}
          </Section>
        )}

        {/* Optional */}
        {optional.length > 0 && (
          <Section title="Optional" count={optional.length}>
            {optional.map((v) => (
              <EnvVarRow
                key={v.name}
                item={v}
                value={values[v.name] ?? ""}
                revealed={revealed.has(v.name)}
                onToggleReveal={() =>
                  setRevealed((p) => {
                    const n = new Set(p);
                    n.has(v.name) ? n.delete(v.name) : n.add(v.name);
                    return n;
                  })
                }
                onChange={(val) => setValues((p) => ({ ...p, [v.name]: val }))}
              />
            ))}
          </Section>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
        {title}
        <Badge variant="secondary" className="text-xs">{count}</Badge>
      </p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function EnvVarRow({
  item,
  value,
  revealed,
  onToggleReveal,
  onChange,
}: {
  item: EnvVarItem;
  value: string;
  revealed: boolean;
  onToggleReveal: () => void;
  onChange: (v: string) => void;
}) {
  const hasValue = value.trim().length > 0;
  const statusIcon = item.detected ? (
    <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
  ) : item.missing ? (
    <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
  ) : (
    <Plus className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
  );

  return (
    <div className={cn(
      "rounded-lg border p-3 space-y-2",
      item.missing ? "border-orange-400/20 bg-orange-400/5" : "border-border/30 bg-muted/10"
    )}>
      <div className="flex items-start gap-2">
        {statusIcon}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <code className="text-xs font-mono font-semibold text-foreground">{item.name}</code>
            {item.provider && (
              <Badge variant="outline" className="text-xs text-muted-foreground py-0">
                {item.provider}
              </Badge>
            )}
            {item.sensitive && (
              <Badge variant="outline" className="text-xs text-yellow-400/80 border-yellow-400/30 py-0">
                sensitive
              </Badge>
            )}
            {item.detected && (
              <Badge variant="outline" className="text-xs text-green-400/80 border-green-400/30 py-0">
                detected
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
        </div>
      </div>

      {/* Input for missing values */}
      {(item.missing || !item.detected) && (
        <div className="relative">
          <Input
            type={item.sensitive && !revealed ? "password" : "text"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={item.sensitive ? "Enter value (not stored)" : "Enter value"}
            className={cn(
              "h-7 text-xs font-mono pr-8",
              hasValue ? "border-green-400/40" : ""
            )}
          />
          {item.sensitive && (
            <button
              onClick={onToggleReveal}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
