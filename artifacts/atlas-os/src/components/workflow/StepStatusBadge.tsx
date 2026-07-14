import { Badge } from "@/components/ui/badge";
import type { StepStatus, StepType } from "@/types/workflow";

const STATUS_STYLES: Record<StepStatus, string> = {
  pending:   "bg-zinc-800 text-zinc-400 border-zinc-700",
  running:   "bg-orange-500/20 text-orange-400 border-orange-500/40 animate-pulse",
  completed: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
  failed:    "bg-red-500/20 text-red-400 border-red-500/40",
  skipped:   "bg-zinc-800 text-zinc-500 border-zinc-700",
  retrying:  "bg-amber-500/20 text-amber-400 border-amber-500/40",
  cancelled: "bg-zinc-800 text-zinc-500 border-zinc-700",
};

const STEP_TYPE_ICONS: Record<StepType, string> = {
  action:       "⚡",
  condition:    "◀▶",
  decision:     "🧠",
  input:        "📝",
  approval:     "✅",
  validation:   "🔍",
  notification: "🔔",
  delay:        "⏱",
  retry:        "🔄",
  rollback:     "↩",
};

interface StepStatusBadgeProps {
  status: StepStatus;
  type?: StepType;
  showIcon?: boolean;
}

export function StepStatusBadge({ status, type, showIcon = false }: StepStatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={`text-xs capitalize ${STATUS_STYLES[status] ?? STATUS_STYLES.pending}`}
    >
      {showIcon && type && <span className="mr-1">{STEP_TYPE_ICONS[type]}</span>}
      {status}
    </Badge>
  );
}

export { STEP_TYPE_ICONS };
