'use client';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

  const passed = quizPassed({ score, total: questions.length });

  return (
    <div className="not-prose my-6 flex flex-col gap-4 font-mono" id="quiz">
      {questions.map((q, qi) => (
        <section key={qi} className="rounded-md border bg-card text-sm" aria-labelledby={`${id}-q${qi}`}>
          <h3 id={`${id}-q${qi}`} className="flex gap-2 border-b px-4 py-3 font-semibold leading-6">
            <span className="shrink-0 text-primary tabular-nums">
              q{qi + 1}/{questions.length} $
            </span>
            <span className="font-sans">
              <Text>{q.question}</Text>
            </span>
          </h3>
          <div className="flex flex-col gap-3 p-3">
            <RadioGroup
              value={answers[qi] === undefined ? null : String(answers[qi])}
              onValueChange={(value) =>
                setAnswers((current) => current.map((a, i) => (i === qi ? Number(value) : a)))
              }
              disabled={checked}
              className="gap-1"
            >
              {q.options.map((option, oi) => {
                const selected = answers[qi] === oi;
                const right = checked && oi === q.answer;
                const wrong = checked && selected && oi !== q.answer;
                return (
                  <label
                    key={oi}
                    className={cn(
                      'relative flex cursor-pointer items-start gap-3 rounded-sm border border-transparent px-2 py-1.5 transition-colors has-[:focus-visible]:border-ring',
                      !checked && 'hover:bg-muted',
                      !checked && selected && 'bg-accent text-accent-foreground',
                      right && 'border-established/50 bg-established/10',
                      wrong && 'border-destructive/50 bg-destructive/10',
                      checked && 'cursor-default',
                    )}
                  >
                    {/* The real radio stays for keyboards and screen readers; the [*] shows its state. */}
                    <span className="sr-only">
                      <RadioGroupItem value={String(oi)} />
                    </span>
                    <span className="shrink-0 whitespace-pre text-muted-foreground" aria-hidden>
                      <span className={cn(selected && 'text-primary')}>{selected ? '[*]' : '[ ]'}</span>{' '}
                      {String.fromCharCode(97 + oi)})
                    </span>
                    <span className="flex-1 font-sans">
                      <Text>{option}</Text>
                    </span>
                    {right && <span className="shrink-0 text-established">OK</span>}
                    {wrong && <span className="shrink-0 text-destructive">ERR</span>}
                  </label>
                );
              })}
            </RadioGroup>
            {checked && (
              <p className="px-2 text-muted-foreground">
                <span className="text-primary/70"># </span>
                <span className="font-sans">
                  <Text>{q.explanation}</Text>
                </span>
              </p>
            )}
          </div>
        </section>
      ))}

      <div className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
        {checked ? (
          <>
            <p>
              <span className="text-primary">$</span> show quiz {id}
            </p>
            <p className={passed ? 'text-established' : 'text-connecting'}>
              State: {passed ? 'Established' : 'Active'} · {score}/{questions.length} right
              {passed ? '' : ' · you need 80% to pass'}
            </p>
            <div>
              <Button variant="outline" onClick={retry}>
                <RotateCcw />
                Try again
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              {answers.filter((a) => a !== undefined).length}/{questions.length} answered
              {best && ` · best so far: ${best.score}/${best.total}`}
            </p>
            <div>
              <Button onClick={check} disabled={!allAnswered}>
                $ check answers
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
