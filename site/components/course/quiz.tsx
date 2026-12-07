'use client';
import { useState } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { quizPassed, saveQuizResult, useProgress } from '@/lib/progress';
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

/** A module quiz. Used in a module's index.mdx: `<Quiz id="bgp-fundamentals" questions={[...]} />`. */
export function Quiz({ id, questions }: { id: string; questions: QuizQuestion[] }) {
  const [answers, setAnswers] = useState<(number | undefined)[]>(() => questions.map(() => undefined));
  const [checked, setChecked] = useState(false);
  const best = useProgress().quizzes[id];

  const score = questions.filter((q, i) => answers[i] === q.answer).length;
  const allAnswered = answers.every((a) => a !== undefined);

  function check() {
    setChecked(true);
    // Keep the best attempt, so a retry can't lower a passed quiz.
    if (!best || score >= best.score) saveQuizResult(id, { score, total: questions.length });
  }

  function retry() {
    setAnswers(questions.map(() => undefined));
    setChecked(false);
  }

  return (
    <div className="not-prose my-6 flex flex-col gap-4" id="quiz">
      {questions.map((q, qi) => (
        <Card key={qi} size="sm">
          <CardHeader>
            <CardTitle className="flex gap-2">
              <span className="text-muted-foreground tabular-nums">{qi + 1}.</span>
              <span>
                <Text>{q.question}</Text>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <RadioGroup
              value={answers[qi] === undefined ? null : String(answers[qi])}
              onValueChange={(value) =>
                setAnswers((current) => current.map((a, i) => (i === qi ? Number(value) : a)))
              }
              disabled={checked}
            >
              {q.options.map((option, oi) => {
                const right = checked && oi === q.answer;
                const wrong = checked && oi === answers[qi] && oi !== q.answer;
                return (
                  <label
                    key={oi}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
                      !checked && 'hover:bg-muted/50',
                      right && 'border-established/50 bg-established/10',
                      wrong && 'border-destructive/50 bg-destructive/10',
                    )}
                  >
                    <RadioGroupItem value={String(oi)} className="mt-0.5" />
                    <span className="flex-1">
                      <Text>{option}</Text>
                    </span>
                    {right && <CheckCircle2 className="size-4 shrink-0 text-established" />}
                    {wrong && <XCircle className="size-4 shrink-0 text-destructive" />}
                  </label>
                );
              })}
            </RadioGroup>
            {checked && (
              <p className="text-sm text-muted-foreground">
                <Text>{q.explanation}</Text>
              </p>
            )}
          </CardContent>
        </Card>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        {checked ? (
          <>
            <p
              className={cn(
                'font-medium',
                quizPassed({ score, total: questions.length }) ? 'text-established' : 'text-destructive',
              )}
            >
              {score} of {questions.length} right
              {quizPassed({ score, total: questions.length }) ? ': passed.' : '. You need 80% to pass.'}
            </p>
            <Button variant="outline" onClick={retry}>
              <RotateCcw />
              Try again
            </Button>
          </>
        ) : (
          <>
            <Button onClick={check} disabled={!allAnswered}>
              Check answers
            </Button>
            {best && (
              <span className="text-sm text-muted-foreground">
                Best so far: {best.score}/{best.total}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
