/**
 * MissingFieldsCard
 *
 * Shows a "What's missing" callout when a StructuredDeploymentPlan has
 * one or more missingFields (i.e. confidence < 100).
 * Renders nothing when missingFields is empty or confidence === 100.
 */
import { AlertTriangle, Wrench } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { StructuredMissingField } from "@/types/deployment-plan";

// ─── Field label map ──────────────────────────────────────────────────────────

const FIELD_LABELS: Record<string, string> = {
  framework: "Framework",
  buildCommand: "Build Command",
  outputDirectory: "Output Directory",
  packageManager: "Package Manager",
  database: "Database",
  startCommand: "Start Command",
  runtime: "Runtime",
  port: "Port",
};

function prettyField(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/([A-Z])/g, " $1").trim();
}

/** Split "Description — fix suggestion" into two parts */
function splitReason(reason: string): { description: string; fix: string | null } {
  const idx = reason.indexOf(" — ");
  if (idx === -1) return { description: reason, fix: null };
  return { description: reason.slice(0, idx), fix: reason.slice(idx + 3) };
}

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  missingFields: StructuredMissingField[];
  confidence: number;
}

export function MissingFieldsCard({ missingFields, confidence }: Props) {
  if (confidence >= 100 || missingFields.length === 0) return null;

  return (
    <Card className="border-orange-400/20 bg-orange-400/5">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-xs font-mono uppercase tracking-wider text-orange-400 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          What&apos;s missing
          <Badge
            variant="outline"
            className="ml-1 text-orange-400 border-orange-400/30 text-xs font-mono"
          >
            {missingFields.length} field{missingFields.length !== 1 ? "s" : ""}
          </Badge>
        </CardTitle>
        <p className="text-xs text-muted-foreground mt-0.5 font-sans normal-case tracking-normal">
          Atlas couldn&apos;t detect the following — fix these to raise your confidence score.
        </p>
      </CardHeader>

      <CardContent className="px-4 pb-4 space-y-0">
        {missingFields.map((item, i) => {
          const { description, fix } = splitReason(item.reason);
          return (
            <div key={item.field}>
              {i > 0 && <Separator className="my-3 opacity-30" />}
              <div className="flex items-start gap-3 pt-2">
                {/* Field pill */}
                <Badge
                  variant="outline"
                  className="shrink-0 text-xs font-mono text-orange-300 border-orange-400/30 bg-orange-400/10 mt-0.5"
                >
                  {prettyField(item.field)}
                </Badge>

                <div className="min-w-0 space-y-1">
                  {/* Description */}
                  <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>

                  {/* Fix suggestion */}
                  {fix && (
                    <div className="flex items-start gap-1.5 rounded-md border border-orange-400/15 bg-orange-400/5 px-2 py-1.5">
                      <Wrench className="w-3 h-3 text-orange-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-orange-300 leading-relaxed">{fix}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
