import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { AlertTriangle, CheckCircle, XCircle } from "lucide-react"
import type { AIContext } from "@/types/ai-engine"

interface Props {
  context: AIContext
}

function gradeColor(grade: string): string {
  switch (grade) {
    case "A": return "#22C55E"
    case "B": return "#84CC16"
    case "C": return "#F59E0B"
    case "D": return "#F97316"
    default: return "#EF4444"
  }
}

export function ContextSummaryCard({ context }: Props) {
  const { health, languages, frameworks, databases, security, build, validationErrors, completenessScore } = context

  return (
    <Card className="border-border bg-card/60">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Project Context
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono" style={{ color: gradeColor(health.grade) }}>
              Grade {health.grade}
            </span>
            <span className="text-lg font-bold font-mono" style={{ color: gradeColor(health.grade) }}>
              {health.overallScore}
            </span>
          </div>
        </div>
        <p className="text-sm font-medium mt-0.5">{context.projectName}</p>
        <p className="text-xs text-muted-foreground">{context.projectType}</p>
      </CardHeader>

      <CardContent className="px-4 pb-3 space-y-3">
        {/* Completeness */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Context Completeness</span>
            <span className="text-xs font-mono text-muted-foreground">{Math.round(completenessScore * 100)}%</span>
          </div>
          <Progress value={completenessScore * 100} className="h-1.5" />
        </div>

        {/* Deployment Readiness */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Deployment Readiness</span>
            <span className="text-xs font-mono text-muted-foreground">{health.deploymentReadiness}/100</span>
          </div>
          <Progress value={health.deploymentReadiness} className="h-1.5" />
        </div>

        <Separator className="bg-border/40" />

        {/* Languages */}
        {languages.length > 0 && (
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">Languages</p>
            <div className="flex flex-wrap gap-1">
              {languages.map((lang) => (
                <Badge key={lang.name} variant="outline" className="text-[10px] font-mono">
                  {lang.name} {Math.round(lang.percentage)}%
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Frameworks */}
        {frameworks.length > 0 && (
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">Frameworks</p>
            <div className="flex flex-wrap gap-1">
              {frameworks.map((fw) => (
                <Badge key={fw.name} variant="outline" className="text-[10px] font-mono capitalize">
                  {fw.name}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Databases */}
        {databases.length > 0 && (
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">Databases</p>
            <div className="flex flex-wrap gap-1">
              {databases.map((db) => (
                <Badge key={db.name} variant="outline" className="text-[10px] font-mono">
                  {db.name}{db.hasORM && db.ormName ? ` + ${db.ormName}` : ""}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <Separator className="bg-border/40" />

        {/* Security */}
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">Security</p>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs">
              {security.hasAuthProvider
                ? <CheckCircle className="h-3 w-3 text-green-400 shrink-0" />
                : <XCircle className="h-3 w-3 text-zinc-500 shrink-0" />}
              <span className="text-muted-foreground">
                {security.hasAuthProvider
                  ? `Auth: ${security.authProviders.join(", ")}`
                  : "No auth provider"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {!security.secretsInCode
                ? <CheckCircle className="h-3 w-3 text-green-400 shrink-0" />
                : <XCircle className="h-3 w-3 text-red-400 shrink-0" />}
              <span className="text-muted-foreground">
                {security.secretsInCode ? "Secrets detected in code" : "No secrets in code"}
              </span>
            </div>
          </div>
        </div>

        {/* Build Commands */}
        {(build.buildCommand || build.startCommand || build.devCommand) && (
          <>
            <Separator className="bg-border/40" />
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">Build</p>
              <div className="space-y-1">
                {build.buildCommand && (
                  <div className="flex items-start gap-2 text-xs">
                    <span className="text-muted-foreground/60 shrink-0 w-12">build</span>
                    <code className="font-mono text-[11px] text-muted-foreground truncate">{build.buildCommand}</code>
                  </div>
                )}
                {build.startCommand && (
                  <div className="flex items-start gap-2 text-xs">
                    <span className="text-muted-foreground/60 shrink-0 w-12">start</span>
                    <code className="font-mono text-[11px] text-muted-foreground truncate">{build.startCommand}</code>
                  </div>
                )}
                {build.devCommand && (
                  <div className="flex items-start gap-2 text-xs">
                    <span className="text-muted-foreground/60 shrink-0 w-12">dev</span>
                    <code className="font-mono text-[11px] text-muted-foreground truncate">{build.devCommand}</code>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Validation errors */}
        {validationErrors.length > 0 && (
          <>
            <Separator className="bg-border/40" />
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-amber-400/80 mb-1.5">Configuration Warnings</p>
              <ul className="space-y-1">
                {validationErrors.map((err, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <AlertTriangle className="h-3 w-3 text-amber-400 mt-0.5 shrink-0" />
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
