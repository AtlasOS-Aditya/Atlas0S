import { CheckCircle2, XCircle, AlertTriangle, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadinessChecklistItem, ChecklistSeverity, ChecklistStatus } from "@/types/deployment";

function StatusIcon({ status, severity }: { status: ChecklistStatus; severity: ChecklistSeverity }) {
  if (status === "pass")    return <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />;
  if (severity === "critical") return <XCircle    className="w-4 h-4 text-red-500 flex-shrink-0" />;
  if (severity === "warning")  return <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0" />;
  return <Circle className="w-4 h-4 text-zinc-600 flex-shrink-0" />;
}

function SeverityBadge({ severity }: { severity: ChecklistSeverity }) {
  const cls =
    severity === "critical" ? "bg-red-500/10 text-red-400 border-red-500/20" :
    severity === "warning"  ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" :
                              "bg-zinc-500/10 text-zinc-400 border-zinc-500/20";
  return (
    <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium uppercase tracking-wide", cls)}>
      {severity}
    </span>
  );
}

interface ChecklistItemRowProps {
  item: ReadinessChecklistItem;
}

function ChecklistItemRow({ item }: ChecklistItemRowProps) {
  return (
    <div className={cn(
      "flex items-start gap-3 px-3 py-2.5 rounded-lg border transition-colors",
      item.status === "pass"
        ? "border-zinc-800 bg-zinc-900/30"
        : item.severity === "critical"
          ? "border-red-500/20 bg-red-500/5"
          : item.severity === "warning"
            ? "border-yellow-500/20 bg-yellow-500/5"
            : "border-zinc-800 bg-zinc-900/20",
    )}>
      <StatusIcon status={item.status} severity={item.severity} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn("text-sm font-medium",
            item.status === "pass" ? "text-zinc-300" : "text-white"
          )}>
            {item.label}
          </span>
          {item.status !== "pass" && <SeverityBadge severity={item.severity} />}
        </div>
        <p className="text-xs text-zinc-500 mt-0.5">{item.description}</p>
        {item.action && item.status !== "pass" && (
          <p className="text-xs text-zinc-400 mt-1 font-medium">→ {item.action}</p>
        )}
      </div>
    </div>
  );
}

interface DeploymentChecklistProps {
  items: ReadinessChecklistItem[];
  showAll?: boolean;
}

export function DeploymentChecklist({ items, showAll = false }: DeploymentChecklistProps) {
  const blockers     = items.filter(i => i.severity === "critical" && i.status !== "pass");
  const warnings     = items.filter(i => i.severity === "warning"  && i.status !== "pass");
  const improvements = items.filter(i => i.severity === "optional" && i.status !== "pass");
  const passing      = items.filter(i => i.status === "pass");

  return (
    <div className="space-y-4">
      {blockers.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" />
            Critical Blockers ({blockers.length})
          </h4>
          <div className="space-y-1.5">
            {blockers.map(i => <ChecklistItemRow key={i.id} item={i} />)}
          </div>
        </section>
      )}

      {warnings.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Warnings ({warnings.length})
          </h4>
          <div className="space-y-1.5">
            {warnings.map(i => <ChecklistItemRow key={i.id} item={i} />)}
          </div>
        </section>
      )}

      {improvements.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
            <Circle className="w-3.5 h-3.5" />
            Optional Improvements ({improvements.length})
          </h4>
          <div className="space-y-1.5">
            {improvements.map(i => <ChecklistItemRow key={i.id} item={i} />)}
          </div>
        </section>
      )}

      {(showAll || blockers.length === 0) && passing.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold text-green-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Passing ({passing.length})
          </h4>
          <div className="space-y-1.5">
            {passing.map(i => <ChecklistItemRow key={i.id} item={i} />)}
          </div>
        </section>
      )}
    </div>
  );
}
