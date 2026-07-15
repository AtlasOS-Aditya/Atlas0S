/**
 * M-012A.3 — Smart Questions Panel
 *
 * Renders the questions derived from the StructuredDeploymentPlan.
 * Answers are stored in local component state only — nothing is persisted.
 *
 * Reuses: Card, Badge, Progress, Input, Skeleton, Separator from shadcn.
 * Patterns borrowed from existing SmartQuestions.tsx (components/deployment/).
 */
import { useState } from "react";
import {
  HelpCircle, CheckCircle2, ChevronDown, ChevronUp,
  Lightbulb, Eye, EyeOff, Rocket,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useSmartQuestions } from "@/hooks/use-smart-questions";
import type { SmartQuestion, SmartQuestionCategory } from "@/types/deployment-plan";
import { SMART_QUESTION_CATEGORY_LABELS } from "@/types/deployment-plan";
import { cn } from "@/lib/utils";

// ─── Category colours ─────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<SmartQuestionCategory, string> = {
  env_vars:          "text-yellow-400 border-yellow-400/30",
  build_config:      "text-blue-400 border-blue-400/30",
  database:          "text-purple-400 border-purple-400/30",
  provider_selection: "text-cyan-400 border-cyan-400/30",
};

// ─── Individual question card ─────────────────────────────────────────────────

function QuestionCard({
  question,
  answer,
  onChange,
}: {
  question: SmartQuestion;
  answer: string;
  onChange: (id: string, value: string) => void;
}) {
  const [expanded, setExpanded] = useState(answer === "");
  const [showPassword, setShowPassword] = useState(false);

  const isAnswered = answer.trim() !== "";
  const isPassword = question.validationType === "password";

  return (
    <div
      className={cn(
        "rounded-lg border transition-colors",
        isAnswered
          ? "border-border/40 bg-muted/5"
          : "border-border/60 bg-card/50",
      )}
    >
      {/* Header */}
      <button
        className="w-full flex items-start gap-3 p-3 text-left"
        onClick={() => setExpanded((e) => !e)}
      >
        {isAnswered ? (
          <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
        ) : (
          <HelpCircle className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge
              variant="outline"
              className={cn("text-[10px] px-1.5 py-0 uppercase tracking-wide", CATEGORY_COLORS[question.category])}
            >
              {SMART_QUESTION_CATEGORY_LABELS[question.category]}
            </Badge>
            {question.required && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-orange-400 border-orange-400/30 uppercase tracking-wide">
                Required
              </Badge>
            )}
          </div>
          <p className="text-sm font-medium leading-snug">{question.title}</p>
          {isAnswered && (
            <p className="text-xs text-green-400 mt-0.5 font-mono">
              ✓ {isPassword ? "••••••••" : answer}
            </p>
          )}
        </div>
        {expanded
          ? <ChevronUp   className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
        }
      </button>

      {/* Expanded body */}
      {expanded && (
        <div className="px-3 pb-3 pt-0 space-y-3 border-t border-border/30">
          <p className="text-xs text-muted-foreground flex items-start gap-1.5 pt-3">
            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-yellow-400" />
            {question.description}
          </p>

          {question.suggestedValue && (
            <p className="text-xs text-muted-foreground/70">
              Suggested:{" "}
              <span className="text-foreground font-mono">{question.suggestedValue}</span>
            </p>
          )}

          {/* Input */}
          {question.validationType === "select" && question.selectOptions ? (
            <div className="flex flex-wrap gap-2">
              {question.selectOptions.map((opt) => (
                <button
                  key={opt}
                  onClick={() => onChange(question.id, opt)}
                  className={cn(
                    "px-3 py-1 rounded-md border text-xs font-medium transition-colors",
                    answer === opt
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border/50 bg-muted/10 text-muted-foreground hover:border-primary/50",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <div className="relative">
              <Input
                type={isPassword && !showPassword ? "password" : question.validationType === "number" ? "number" : "text"}
                value={answer}
                onChange={(e) => onChange(question.id, e.target.value)}
                placeholder={question.suggestedValue ?? "Enter a value…"}
                className="h-8 text-sm font-mono pr-8"
              />
              {isPassword && (
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

interface Props {
  projectId: string;
}

export function SmartQuestionsPanel({ projectId }: Props) {
  const { data: questions, isLoading, error } = useSmartQuestions(projectId);

  // Local answer state — keyed by question id
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const handleChange = (id: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <Card className="border-border/50 bg-card/50">
        <CardHeader className="pb-3 pt-4 px-4">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5" />
            Smart Questions
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-2">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error || !questions) {
    return null; // silent — questions are additive, not critical
  }

  // ── No questions ───────────────────────────────────────────────────────────
  if (questions.length === 0) {
    return (
      <Card className="border-border/50 bg-card/50">
        <CardHeader className="pb-3 pt-4 px-4">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5" />
            Smart Questions
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-6 text-center">
          <Rocket className="w-8 h-8 mx-auto text-green-400/40 mb-2" />
          <p className="text-sm font-medium text-green-400">Atlas has everything it needs.</p>
          <p className="text-xs text-muted-foreground mt-1">No missing deployment information detected.</p>
        </CardContent>
      </Card>
    );
  }

  // ── Compute progress ───────────────────────────────────────────────────────
  const required = questions.filter((q) => q.required);
  const answeredRequired = required.filter((q) => (answers[q.id] ?? "").trim() !== "");
  const answeredAll = questions.filter((q) => (answers[q.id] ?? "").trim() !== "");
  const totalAnswered = answeredAll.length;
  const total = questions.length;
  const allRequiredDone = answeredRequired.length === required.length;

  // ── Group by category ──────────────────────────────────────────────────────
  const grouped: Partial<Record<SmartQuestionCategory, SmartQuestion[]>> = {};
  for (const q of questions) {
    (grouped[q.category] ??= []).push(q);
  }

  return (
    <Card className="border-border/50 bg-card/50">
      <CardHeader className="pb-3 pt-4 px-4">
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5" />
            Smart Questions
          </CardTitle>
          {allRequiredDone ? (
            <Badge variant="outline" className="text-green-400 border-green-400/30 text-xs gap-1.5">
              <Rocket className="w-3 h-3" /> Deployment Ready
            </Badge>
          ) : (
            <Badge variant="outline" className="text-orange-400 border-orange-400/30 text-xs">
              {totalAnswered} / {total} complete
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4 space-y-4">
        {/* Progress bar */}
        <div className="space-y-1.5">
          <Progress value={Math.round((totalAnswered / total) * 100)} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            Deployment Readiness · {totalAnswered} of {total} question{total !== 1 ? "s" : ""} answered
            {required.length > 0 && ` · ${answeredRequired.length} of ${required.length} required`}
          </p>
        </div>

        <Separator />

        {/* Questions grouped by category */}
        {(Object.entries(grouped) as [SmartQuestionCategory, SmartQuestion[]][]).map(([cat, qs]) => (
          <div key={cat} className="space-y-2">
            <h4 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              {SMART_QUESTION_CATEGORY_LABELS[cat]}
            </h4>
            {qs.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                answer={answers[q.id] ?? ""}
                onChange={handleChange}
              />
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
