import { useState } from "react"
import { ChevronDown, ChevronRight, AlertTriangle } from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ConfidenceBadge } from "./ConfidenceBadge"
import type { Decision, DecisionType, DecisionStatus, RecommendationPriority, ImpactLevel, EffortLevel } from "@/types/ai-engine"

const DECISION_ICONS: Record<DecisionType, string> = {
  deployment: "🚀",
  hosting: "🏠",
  database: "🗄️",
  security: "🔒",
  architecture: "🏗️",
  cost: "💰",
  performance: "⚡",
  scalability: "📈",
  monitoring: "📊",
  migration: "🔄",
}

function statusColor(status: DecisionStatus): string {
  switch (status) {
    case "confident": return "bg-green-500/20 text-green-400 border-green-500/30"
    case "uncertain": return "bg-amber-500/20 text-amber-400 border-amber-500/30"
    case "insufficient_data": return "bg-zinc-500/20 text-zinc-400 border-zinc-500/30"
  }
}

function priorityColor(priority: RecommendationPriority): string {
  switch (priority) {
    case "critical": return "bg-red-500/20 text-red-400 border-red-500/30"
    case "high": return "bg-orange-500/20 text-orange-400 border-orange-500/30"
    case "medium": return "bg-amber-500/20 text-amber-400 border-amber-500/30"
    case "low": return "bg-zinc-500/20 text-zinc-400 border-zinc-500/30"
  }
}

function impactLabel(impact: ImpactLevel): string {
  switch (impact) {
    case "high": return "High Impact"
    case "medium": return "Med Impact"
    case "low": return "Low Impact"
  }
}

function effortLabel(effort: EffortLevel): string {
  switch (effort) {
    case "low": return "Low Effort"
    case "medium": return "Med Effort"
    case "high": return "High Effort"
    case "very_high": return "Very High Effort"
  }
}

interface AccordionSectionProps {
  title: string
  children: React.ReactNode
  defaultOpen?: boolean
}

function AccordionSection({ title, children, defaultOpen = false }: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border border-border/50 rounded-md overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-mono uppercase tracking-wider text-muted-foreground hover:bg-muted/30 transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        {title}
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 text-sm">
          {children}
        </div>
      )}
    </div>
  )
}

interface Props {
  decision: Decision
}

export function DecisionCard({ decision }: Props) {
  const icon = DECISION_ICONS[decision.decisionType]
  const label = decision.decisionType.charAt(0).toUpperCase() + decision.decisionType.slice(1)

  return (
    <Card className="border-border bg-card/60 flex flex-col gap-0">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl shrink-0">{icon}</span>
            <div className="min-w-0">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            <span className={`inline-flex items-center rounded border text-[10px] font-mono px-1.5 py-0 ${statusColor(decision.status)}`}>
              {decision.status.replace("_", " ")}
            </span>
            <ConfidenceBadge score={decision.confidence} size="sm" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground mt-1 leading-snug">{decision.summary}</p>
      </CardHeader>

      <CardContent className="px-4 pb-3 flex flex-col gap-2">
        {/* Recommendations */}
        <AccordionSection title={`Recommendations (${decision.recommendations.length})`} defaultOpen={decision.recommendations.length > 0}>
          <div className="space-y-2.5 mt-1">
            {decision.recommendations.length === 0 ? (
              <p className="text-xs text-muted-foreground">No recommendations.</p>
            ) : decision.recommendations.map((rec) => (
              <div key={rec.id} className="rounded bg-muted/30 p-2.5 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-sm leading-snug">{rec.title}</p>
                  <span className={`inline-flex items-center rounded border text-[10px] font-mono px-1.5 py-0 shrink-0 ${priorityColor(rec.priority)}`}>
                    {rec.priority}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{rec.description}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                    {impactLabel(rec.impact)}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                    {effortLabel(rec.estimatedEffort)}
                  </span>
                  {rec.tags.map((tag) => (
                    <span key={tag} className="text-[10px] font-mono text-muted-foreground/70 bg-muted/50 px-1.5 py-0.5 rounded border border-border/30">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </AccordionSection>

        {/* Explanation */}
        <AccordionSection title="Explanation">
          <div className="space-y-3 mt-1">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">WHY</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{decision.explanation.why}</p>
            </div>
            <Separator className="bg-border/40" />
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">HOW</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{decision.explanation.how}</p>
            </div>

            {decision.explanation.tradeoffs.length > 0 && (
              <>
                <Separator className="bg-border/40" />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">TRADEOFFS</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left text-green-400/70 pb-1 font-normal w-1/2">Pro</th>
                        <th className="text-left text-red-400/70 pb-1 font-normal w-1/2">Con</th>
                      </tr>
                    </thead>
                    <tbody>
                      {decision.explanation.tradeoffs.map((t, i) => (
                        <tr key={i} className="border-t border-border/20">
                          <td className="py-1 pr-2 text-muted-foreground align-top">{t.pro}</td>
                          <td className="py-1 text-muted-foreground align-top">{t.con}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {decision.explanation.risks.length > 0 && (
              <>
                <Separator className="bg-border/40" />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">RISKS</p>
                  <ul className="space-y-1">
                    {decision.explanation.risks.map((risk, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <AlertTriangle className="h-3 w-3 text-amber-400 mt-0.5 shrink-0" />
                        {risk}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            {decision.explanation.alternatives.length > 0 && (
              <>
                <Separator className="bg-border/40" />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-2">ALTERNATIVES</p>
                  <div className="space-y-2">
                    {decision.explanation.alternatives.map((alt, i) => (
                      <div key={i} className="rounded bg-muted/20 p-2 space-y-1">
                        <p className="text-xs font-medium">{alt.title}</p>
                        <p className="text-xs text-muted-foreground">{alt.description}</p>
                        {alt.tradeoffs.length > 0 && (
                          <ul className="list-disc list-inside text-[11px] text-muted-foreground/70 space-y-0.5">
                            {alt.tradeoffs.map((t, j) => <li key={j}>{t}</li>)}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </AccordionSection>

        {/* Rule Engine Signals */}
        <AccordionSection title={`Rule Engine Signals (${decision.ruleEngineResult.signals.length})`}>
          <div className="space-y-2 mt-1">
            {decision.ruleEngineResult.signals.length === 0 ? (
              <p className="text-xs text-muted-foreground">No signals detected.</p>
            ) : (
              <ul className="space-y-1">
                {decision.ruleEngineResult.signals.map((signal, i) => (
                  <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                    <span className="text-[#F97316] mt-0.5">›</span>
                    {signal}
                  </li>
                ))}
              </ul>
            )}
            <div className="pt-1 flex items-center gap-2">
              <span className="text-[10px] font-mono text-muted-foreground">
                {decision.ruleEngineResult.matchedRules.filter((r) => r.matched).length}/{decision.ruleEngineResult.totalRules} rules matched
              </span>
              <ConfidenceBadge score={decision.ruleEngineResult.confidence} size="sm" />
            </div>
          </div>
        </AccordionSection>
      </CardContent>
    </Card>
  )
}
