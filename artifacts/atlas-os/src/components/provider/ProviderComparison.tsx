import { cn } from "@/lib/utils";
import { CheckCircle2, XCircle, Trophy, TrendingUp } from "lucide-react";
import type { ComparisonResult, Provider } from "@/types/provider";
import { PROVIDER_TYPE_ICONS } from "@/types/provider";

interface ProviderComparisonProps {
  result: ComparisonResult;
}

function ScoreBar({ score, winner }: { score: number; winner: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-zinc-800">
        <div
          className={cn("h-full rounded-full transition-all", winner ? "bg-[#E8700A]" : "bg-zinc-600")}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className={cn("text-xs font-mono w-8 text-right", winner ? "text-[#E8700A]" : "text-zinc-400")}>
        {score}
      </span>
    </div>
  );
}

export function ProviderComparison({ result }: ProviderComparisonProps) {
  const { providers, dimensions, pros, cons, tradeoffs, estimatedCost, recommendation, recommendationReason, overallScores } = result;

  return (
    <div className="space-y-6">
      {/* Overall scores */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#E8700A]" />
          <h3 className="text-sm font-semibold text-white">Overall Score</h3>
        </div>
        <div className="p-4 space-y-3">
          {providers.map((p) => (
            <div key={p.id} className="space-y-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base">{PROVIDER_TYPE_ICONS[p.type]}</span>
                  <span className="text-sm text-white font-medium">{p.name}</span>
                  {p.id === recommendation && (
                    <Trophy className="w-3.5 h-3.5 text-[#E8700A]" />
                  )}
                </div>
                <span className="text-xs text-zinc-400">{estimatedCost[p.id]}</span>
              </div>
              <ScoreBar score={overallScores[p.id] ?? 0} winner={p.id === recommendation} />
            </div>
          ))}
        </div>
      </section>

      {/* Recommendation */}
      <section className="rounded-lg border border-[#E8700A]/30 bg-[#E8700A]/5 p-4">
        <div className="flex items-center gap-2 mb-2">
          <Trophy className="w-4 h-4 text-[#E8700A]" />
          <h3 className="text-sm font-semibold text-[#E8700A]">Recommendation</h3>
        </div>
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-white">
            {providers.find((p) => p.id === recommendation)?.name}
          </span>{" "}
          — {recommendationReason}
        </p>
      </section>

      {/* Dimension scores */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h3 className="text-sm font-semibold text-white">Dimension Analysis</h3>
        </div>
        <div className="divide-y divide-zinc-800">
          {dimensions.map((dim) => (
            <div key={dim.name} className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-300">{dim.name}</span>
                <span className="text-[10px] text-zinc-500">{dim.explanation}</span>
              </div>
              <div className="space-y-1.5">
                {providers.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <span className="text-xs text-zinc-500 w-28 truncate">{p.name}</span>
                    <ScoreBar
                      score={dim.weights[p.id] ?? 0}
                      winner={dim.winner === p.id}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pros/Cons */}
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${providers.length}, 1fr)` }}>
        {providers.map((p) => (
          <section key={p.id} className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
            <div className="px-3 py-2.5 border-b border-zinc-800 flex items-center gap-2">
              <span className="text-base">{PROVIDER_TYPE_ICONS[p.type]}</span>
              <span className="text-sm font-semibold text-white">{p.name}</span>
            </div>
            <div className="p-3 space-y-3">
              <div>
                <p className="text-[10px] font-semibold text-emerald-400 uppercase mb-1.5">Pros</p>
                <ul className="space-y-1">
                  {(pros[p.id] ?? []).slice(0, 5).map((item, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-zinc-300">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-0.5 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[10px] font-semibold text-red-400 uppercase mb-1.5">Cons</p>
                <ul className="space-y-1">
                  {(cons[p.id] ?? []).slice(0, 4).map((item, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-zinc-400">
                      <XCircle className="w-3 h-3 text-red-400 mt-0.5 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Tradeoffs */}
      {tradeoffs.length > 0 && (
        <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Tradeoffs</h3>
          <ul className="space-y-2">
            {tradeoffs.map((t, i) => (
              <li key={i} className="text-sm text-zinc-300 flex items-start gap-2">
                <span className="text-[#E8700A] mt-0.5 flex-shrink-0">→</span>
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
