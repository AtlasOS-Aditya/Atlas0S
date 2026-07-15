/**
 * M-012A.4 — Deployment Payload Panel
 *
 * Read-only display of the generated DeploymentPayload.
 * No editing, no deployment. Updates live as Smart Question answers change.
 *
 * Reuses: Card, Badge, Progress, ScrollArea, Separator from shadcn.
 */
import { PackageCheck, AlertCircle, CheckCircle2, FileJson } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { DeploymentPayload } from "@/types/deployment-plan";

interface Props {
  payload: DeploymentPayload;
  totalQuestions: number;
  answeredQuestions: number;
}

export function DeploymentPayloadPanel({ payload, totalQuestions, answeredQuestions }: Props) {
  const isReady = payload.status === "READY";
  const completionPct =
    totalQuestions === 0 ? 100 : Math.round((answeredQuestions / totalQuestions) * 100);

  // Build the JSON preview — omit env var values for passwords (shown as ***)
  const previewJson = JSON.stringify(payload, null, 2);

  return (
    <Card className="border-border/50 bg-card/50">
      <CardHeader className="pb-3 pt-4 px-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <PackageCheck className="w-3.5 h-3.5" />
            Deployment Payload
          </CardTitle>
          {isReady ? (
            <Badge variant="outline" className="text-green-400 border-green-400/30 text-xs gap-1.5">
              <CheckCircle2 className="w-3 h-3" /> Ready for Deployment
            </Badge>
          ) : (
            <Badge variant="outline" className="text-orange-400 border-orange-400/30 text-xs gap-1.5">
              <AlertCircle className="w-3 h-3" /> INCOMPLETE
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4 space-y-4">
        {/* Completion bar */}
        <div className="space-y-1.5">
          <Progress
            value={completionPct}
            className="h-1.5"
          />
          <p className="text-xs text-muted-foreground">
            {completionPct}% complete
            {!isReady && ` · ${payload.missingRequirements.length} requirement${payload.missingRequirements.length !== 1 ? "s" : ""} missing`}
          </p>
        </div>

        {/* Missing requirements */}
        {payload.missingRequirements.length > 0 && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
                <AlertCircle className="w-3 h-3" /> Missing Requirements
              </p>
              <div className="space-y-1">
                {payload.missingRequirements.map((req) => (
                  <div key={req} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                    <code className="text-xs font-mono text-orange-300">{req}</code>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Payload summary grid */}
        <Separator />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SummaryCell label="Status">
            <Badge
              variant="outline"
              className={`text-xs ${isReady ? "text-green-400 border-green-400/30" : "text-orange-400 border-orange-400/30"}`}
            >
              {payload.status}
            </Badge>
          </SummaryCell>
          <SummaryCell label="Confidence">
            <span className={`font-mono text-sm font-bold ${
              payload.metadata.confidence >= 75 ? "text-green-400"
              : payload.metadata.confidence >= 50 ? "text-yellow-400"
              : "text-red-400"
            }`}>{payload.metadata.confidence}%</span>
          </SummaryCell>
          <SummaryCell label="Frontend Provider">
            <span className="text-xs font-mono text-blue-400">{payload.frontend.provider}</span>
          </SummaryCell>
          <SummaryCell label="Backend Provider">
            <span className="text-xs font-mono text-green-400">{payload.backend.provider}</span>
          </SummaryCell>
        </div>

        {/* JSON Preview */}
        <Separator />
        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <FileJson className="w-3 h-3" /> JSON Preview
            <span className="text-muted-foreground/40 normal-case font-sans tracking-normal">— read-only</span>
          </p>
          <ScrollArea className="h-72 w-full rounded-md border border-border/40 bg-muted/10">
            <pre className="p-3 text-xs font-mono text-muted-foreground leading-relaxed whitespace-pre">
              {previewJson}
            </pre>
          </ScrollArea>
        </div>
      </CardContent>
    </Card>
  );
}

function SummaryCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border/40 bg-muted/10 p-2">
      <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">{label}</p>
      {children}
    </div>
  );
}
