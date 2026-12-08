'use client';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, RotateCcw, XCircle } from 'lucide-react';
import { course } from '@/course.config.mjs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { quizPassed, quizRatio, saveQuizResult, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

/** Renders `inline code` in question and option text. */
function Text({ children }: { children: string }) {
  return children.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

export type QuizQuestion = {
  question: string;
  options: string[];
  /** Index of the right option in `options`. */
  answer: number;
  /** Shown after checking: why the right answer is right. */
  explanation: string;
};

function findNextModule(quizId: string) {
  const published = course.modules.filter((m) => m.published);
  const idx = published.findIndex((m) => m.slug === quizId);
  const next = idx >= 0 ? published[idx + 1] : undefined;
  return next ? { title: next.title, url: `/docs/${next.slug}` } : undefined;
}

/** A module quiz. Used in a module's quiz.mdx: `<Quiz id="bgp-fundamentals" questions={[...]} />`. */
export function Quiz({ id, questions }: { id: string; questions: QuizQuestion[] }) {
  const [answers, setAnswers] = useState<(number | undefined)[]>(() => questions.map(() => undefined));
  const [checked, setChecked] = useState(false);
  const best = useProgress().quizzes[id];

  const score = questions.filter((q, i) => answers[i] === q.answer).length;
  const currentResult = { score, total: questions.length };
  const allAnswered = answers.every((a) => a !== undefined);
  const passedNow = checked && quizPassed(currentResult);
  const bestPassed = quizPassed(best);
  const nextModule = findNextModule(id);

  function check() {
    setChecked(true);
    // Compare by percentage so a retry can't lower a passed quiz even if question count changes.
    if (!best || quizRatio(currentResult) >= quizRatio(best)) {
      saveQuizResult(id, currentResult);
    }
  }

  function retry() {
    setAnswers(questions.map(() => undefined));
    setChecked(false);
  }

  return (
    <div className="not-prose my-6 flex flex-col gap-5" id="quiz">
      {/* Status Banner when the learner has already taken this quiz */}
      {best && (
        <Alert
          className={cn(
            'items-center',
            bestPassed
              ? 'border-established/40 bg-established/10 text-foreground'
              : 'border-connecting/40 bg-connecting/10 text-foreground',
          )}
        >
          {bestPassed ? (
            <CheckCircle2 className="size-4 text-established" />
          ) : (
            <CircleAlert className="size-4 text-connecting" />
          )}
          <AlertTitle className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-wide">
            <span>State: {bestPassed ? 'Established' : 'Active'}</span>
            <Badge
              variant="outline"
              className={cn(
                'font-mono text-[11px]',
                bestPassed ? 'border-established/40 text-established' : 'border-connecting/40 text-connecting',
              )}
            >
              best {best.score}/{best.total} ({Math.round(quizRatio(best) * 100)}%)
            </Badge>
          </AlertTitle>
          <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <span>
              {bestPassed
                ? 'You have already passed this module quiz. You can review the questions or move on.'
                : 'You need at least 80% to establish this module. Retake the quiz below.'}
            </span>
            {bestPassed && nextModule && (
              <a href={nextModule.url} className={cn(buttonVariants({ size: 'sm' }), 'shrink-0')}>
                Next module: {nextModule.title}
                <ArrowRight className="size-3.5" />
              </a>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Question Cards */}
      {questions.map((q, qi) => (
        <section key={qi} className="overflow-hidden rounded-xl border bg-card text-sm" aria-labelledby={`${id}-q${qi}`}>
          <h3 id={`${id}-q${qi}`} className="flex items-start gap-2.5 border-b bg-muted/30 px-4 py-3.5 font-semibold leading-6">
            <span className="mt-0.5 shrink-0 rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
              {qi + 1}/{questions.length}
            </span>
            <span>
              <Text>{q.question}</Text>
            </span>
          </h3>
          <div className="flex flex-col gap-3 p-4">
            <RadioGroup
              value={answers[qi] === undefined ? null : String(answers[qi])}
              onValueChange={(value) =>
                setAnswers((current) => current.map((a, i) => (i === qi ? Number(value) : a)))
              }
              disabled={checked}
              className="gap-2"
            >
              {q.options.map((option, oi) => {
                const selected = answers[qi] === oi;
                const right = checked && oi === q.answer;
                const wrong = checked && selected && oi !== q.answer;
                return (
                  <label
                    key={oi}
                    className={cn(
                      'relative flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                      !checked && !selected && 'border-border/70 bg-background hover:bg-muted/50',
                      !checked && selected && 'border-primary/50 bg-accent/60',
                      right && 'border-established/50 bg-established/10',
                      wrong && 'border-destructive/50 bg-destructive/10',
                      checked && 'cursor-default',
                    )}
                  >
                    <RadioGroupItem value={String(oi)} className="mt-0.5" />
                    <span className="flex-1 leading-relaxed">
                      <Text>{option}</Text>
                    </span>
                    {right && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-established" />}
                    {wrong && <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />}
                  </label>
                );
              })}
            </RadioGroup>
            {checked && (
              <p className="rounded-lg border border-border/70 bg-muted/35 px-3 py-2.5 text-sm leading-relaxed text-muted-foreground">
                <Text>{q.explanation}</Text>
              </p>
            )}
          </div>
        </section>
      ))}

      {/* Submission / Result Footer */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm sm:flex-row sm:items-center sm:justify-between">
        {checked ? (
          <>
            <div className="flex flex-col gap-1">
              <p
                className={cn(
                  'font-mono text-sm font-semibold',
                  passedNow ? 'text-established' : 'text-connecting',
                )}
              >
                State: {passedNow ? 'Established' : 'Active'} · {score}/{questions.length} right (
                {Math.round(quizRatio(currentResult) * 100)}%)
              </p>
              <p className="text-xs text-muted-foreground">
                {passedNow
                  ? 'Module quiz passed — this layer is now established in your topology map.'
                  : 'You need at least 80% to pass. Review the explanations above and try again.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={retry}>
                <RotateCcw className="size-4" />
                Try again
              </Button>
              {passedNow && nextModule && (
                <a href={nextModule.url} className={cn(buttonVariants())}>
                  Next module: {nextModule.title}
                  <ArrowRight className="size-4" />
                </a>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="font-mono text-xs text-muted-foreground">
              {answers.filter((a) => a !== undefined).length}/{questions.length} answered
              {best && ` · best so far: ${best.score}/${best.total} (${Math.round(quizRatio(best) * 100)}%)`}
            </p>
            <Button onClick={check} disabled={!allAnswered}>
              Check answers
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
