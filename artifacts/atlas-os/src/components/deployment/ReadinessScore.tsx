import { cn } from "@/lib/utils";

interface ReadinessScoreProps {
  score: number;
  size?: "sm" | "md" | "lg";
}

function getColor(score: number) {
  if (score >= 90) return { ring: "stroke-green-500",  text: "text-green-400",  bg: "bg-green-500/10",  label: "Deployment Ready" };
  if (score >= 70) return { ring: "stroke-yellow-500", text: "text-yellow-400", bg: "bg-yellow-500/10", label: "Almost Ready" };
  if (score >= 40) return { ring: "stroke-orange-500", text: "text-orange-400", bg: "bg-orange-500/10", label: "Needs Attention" };
  return             { ring: "stroke-red-500",    text: "text-red-400",    bg: "bg-red-500/10",    label: "Not Ready" };
}

export function ReadinessScore({ score, size = "md" }: ReadinessScoreProps) {
  const { ring, text, bg, label } = getColor(score);
  const r       = size === "lg" ? 52 : size === "md" ? 42 : 30;
  const stroke  = size === "lg" ? 6   : size === "md" ? 5   : 4;
  const viewBox = (r + stroke) * 2;
  const cx      = viewBox / 2;
  const circ    = 2 * Math.PI * r;
  const offset  = circ - (score / 100) * circ;
  const textSz  = size === "lg" ? "text-4xl" : size === "md" ? "text-3xl" : "text-xl";
  const dim     = size === "lg" ? 130 : size === "md" ? 106 : 76;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={cn("rounded-full flex items-center justify-center", bg)} style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} viewBox={`0 0 ${viewBox} ${viewBox}`} className="-rotate-90">
          <circle
            cx={cx} cy={cx} r={r}
            fill="none"
            className="stroke-zinc-800"
            strokeWidth={stroke}
          />
          <circle
            cx={cx} cy={cx} r={r}
            fill="none"
            className={ring}
            strokeWidth={stroke}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
        </svg>
        <span className={cn("absolute font-bold tabular-nums", textSz, text)}>{score}</span>
      </div>
      <span className={cn("text-xs font-medium", text)}>{label}</span>
    </div>
  );
}

// ─── Category bars ────────────────────────────────────────────────────────────

interface CategoryBarProps {
  name:   string;
  label:  string;
  score:  number;
  weight: number;
}

export function CategoryBar({ label, score, weight }: CategoryBarProps) {
  const { ring: _, text, bg: __ } = getColor(score);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-300 font-medium">{label}</span>
        <span className={cn("font-bold tabular-nums", text)}>{score}%</span>
      </div>
      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all duration-700",
            score >= 90 ? "bg-green-500" :
            score >= 70 ? "bg-yellow-500" :
            score >= 40 ? "bg-orange-500" : "bg-red-500"
          )}
          style={{ width: `${score}%` }}
        />
      </div>
      <div className="text-zinc-600 text-[10px]">{Math.round(weight * 100)}% weight</div>
    </div>
  );
}
