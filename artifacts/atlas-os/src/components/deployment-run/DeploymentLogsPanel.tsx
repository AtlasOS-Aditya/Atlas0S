import { useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Terminal } from "lucide-react";
import type { DeploymentLog } from "@/types/deployment-run";
import { LOG_LEVEL_COLORS, LOG_LEVEL_PREFIXES } from "@/types/deployment-run";

interface Props {
  logs: DeploymentLog[];
  isLive?: boolean;
}

const PROVIDER_COLORS: Record<string, string> = {
  Vercel: "text-violet-400",
  Render: "text-cyan-400",
  Neon: "text-teal-400",
};

const STEP_LABELS: Record<string, string> = {
  validate: "VALIDATE",
  frontend: "FRONTEND",
  backend: "BACKEND",
  database: "DATABASE",
  complete: "COMPLETE",
  cancel: "CANCEL",
};

export function DeploymentLogsPanel({ logs, isLive }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLive) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs.length, isLive]);

  return (
    <Card className="border bg-card h-full flex flex-col">
      <CardHeader className="pb-2 shrink-0">
        <CardTitle className="text-sm flex items-center gap-2">
          <Terminal className="w-4 h-4 text-primary" />
          Deployment Logs
          {isLive && (
            <span className="ml-auto flex items-center gap-1 text-xs text-green-400 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              LIVE
            </span>
          )}
          {!isLive && (
            <span className="ml-auto text-xs text-muted-foreground font-mono">
              {logs.length} lines
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 p-0 min-h-0">
        <ScrollArea className="h-full px-4 pb-4">
          {logs.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-xs text-muted-foreground font-mono">
              Waiting for pipeline to start…
            </div>
          ) : (
            <div className="space-y-0.5 font-mono text-xs">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start gap-2 py-0.5 hover:bg-muted/20 rounded px-1 -mx-1">
                  {/* Timestamp */}
                  <span className="text-muted-foreground/50 shrink-0 pt-px w-20 text-right">
                    {new Date(log.timestamp).toLocaleTimeString("en-US", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    })}
                  </span>

                  {/* Step tag */}
                  <span className="text-muted-foreground/60 shrink-0 w-16 uppercase text-[10px] pt-px">
                    {STEP_LABELS[log.step] ?? log.step.toUpperCase()}
                  </span>

                  {/* Provider tag */}
                  {log.provider ? (
                    <span className={`shrink-0 w-12 text-[10px] pt-px ${PROVIDER_COLORS[log.provider] ?? "text-muted-foreground"}`}>
                      {log.provider}
                    </span>
                  ) : (
                    <span className="shrink-0 w-12" />
                  )}

                  {/* Level prefix + message */}
                  <span className={`flex items-start gap-1 ${LOG_LEVEL_COLORS[log.level]}`}>
                    <span className="shrink-0">{LOG_LEVEL_PREFIXES[log.level]}</span>
                    <span className="break-all">{log.message}</span>
                  </span>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
