interface Props {
  score: number
  size?: "sm" | "md"
}

export function ConfidenceBadge({ score, size = "md" }: Props) {
  const pct = Math.round(score * 100)

  let colorClass: string
  if (pct >= 70) {
    colorClass = "bg-green-500/20 text-green-400 border-green-500/30"
  } else if (pct >= 40) {
    colorClass = "bg-amber-500/20 text-amber-400 border-amber-500/30"
  } else {
    colorClass = "bg-red-500/20 text-red-400 border-red-500/30"
  }

  const sizeClass = size === "sm"
    ? "text-[10px] px-1.5 py-0"
    : "text-xs px-2 py-0.5"

  return (
    <span
      className={`inline-flex items-center rounded border font-mono font-semibold ${colorClass} ${sizeClass}`}
    >
      {pct}%
    </span>
  )
}
