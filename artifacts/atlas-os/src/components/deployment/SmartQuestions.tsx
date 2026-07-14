import { useState } from "react";
import { MessageSquare, ChevronDown, ChevronUp, CheckCircle2, Send, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadinessQuestion, QuestionCategory } from "@/types/deployment";
import { CATEGORY_LABELS, PRIORITY_COLORS } from "@/types/deployment";

interface SmartQuestionsProps {
  questions:      ReadinessQuestion[];
  onAnswer:       (questionId: string, answer: string) => void;
  isAnswering:    boolean;
}

function QuestionCard({
  question,
  onAnswer,
  isAnswering,
}: {
  question:    ReadinessQuestion;
  onAnswer:    (id: string, answer: string) => void;
  isAnswering: boolean;
}) {
  const [expanded, setExpanded] = useState(!question.answered);
  const [value, setValue]       = useState(question.answer ?? question.suggestedDefault ?? "");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!value.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onAnswer(question.id, value.trim());
      setExpanded(false);
    } finally {
      setSubmitting(false);
    }
  };

  const priorityCls = PRIORITY_COLORS[question.priority];

  return (
    <div className={cn(
      "rounded-lg border transition-colors",
      question.answered
        ? "border-zinc-800 bg-zinc-900/20"
        : "border-zinc-700 bg-zinc-900/50",
    )}>
      {/* Header */}
      <button
        className="w-full flex items-start gap-3 p-3 text-left"
        onClick={() => setExpanded(e => !e)}
      >
        {question.answered
          ? <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
          : <MessageSquare className="w-4 h-4 text-zinc-400 flex-shrink-0 mt-0.5" />
        }
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium uppercase tracking-wide", priorityCls)}>
              {question.priority}
            </span>
            <span className="text-[10px] text-zinc-500 font-medium uppercase tracking-wide">
              {CATEGORY_LABELS[question.category as QuestionCategory] ?? question.category}
            </span>
            {!question.required && (
              <span className="text-[10px] text-zinc-600 font-medium uppercase tracking-wide">optional</span>
            )}
          </div>
          <p className="text-sm text-white leading-snug">{question.question}</p>
          {question.answered && question.answer && (
            <p className="text-xs text-green-400 mt-1 font-medium">✓ {question.answer}</p>
          )}
        </div>
        {expanded
          ? <ChevronUp   className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-0.5" />
          : <ChevronDown className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-0.5" />
        }
      </button>

      {/* Expanded body */}
      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-zinc-800 pt-3">
          <p className="text-xs text-zinc-400 flex items-start gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-yellow-500" />
            {question.reason}
          </p>

          {question.suggestedDefault && (
            <p className="text-xs text-zinc-500">
              Suggested: <span className="text-zinc-300 font-mono">{question.suggestedDefault}</span>
            </p>
          )}

          <p className="text-xs text-zinc-500">
            Example: <span className="text-zinc-400 font-mono">{question.exampleAnswer}</span>
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={value}
              onChange={e => setValue(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") handleSubmit(); }}
              placeholder={question.suggestedDefault ?? question.exampleAnswer}
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-md px-3 py-1.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-primary"
            />
            <button
              onClick={handleSubmit}
              disabled={!value.trim() || submitting || isAnswering}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Send className="w-3 h-3" />
              {submitting ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SmartQuestions({ questions, onAnswer, isAnswering }: SmartQuestionsProps) {
  const pending  = questions.filter(q => !q.answered);
  const answered = questions.filter(q =>  q.answered);

  // Group pending by category
  const grouped: Partial<Record<QuestionCategory, ReadinessQuestion[]>> = {};
  for (const q of pending) {
    const cat = q.category as QuestionCategory;
    (grouped[cat] ??= []).push(q);
  }

  if (questions.length === 0) {
    return (
      <div className="text-center py-8 text-zinc-500">
        <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
        <p className="text-sm">No questions generated yet. Run analysis first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {pending.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-zinc-400 font-medium">
            {pending.length} question{pending.length !== 1 ? "s" : ""} need{pending.length === 1 ? "s" : ""} an answer
          </p>
          {Object.entries(grouped).map(([cat, qs]) => (
            <div key={cat} className="space-y-2">
              <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                {CATEGORY_LABELS[cat as QuestionCategory] ?? cat}
              </h4>
              {qs?.map(q => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  onAnswer={onAnswer}
                  isAnswering={isAnswering}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {answered.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-green-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Answered ({answered.length})
          </h4>
          <div className="space-y-1.5">
            {answered.map(q => (
              <QuestionCard
                key={q.id}
                question={q}
                onAnswer={onAnswer}
                isAnswering={isAnswering}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
