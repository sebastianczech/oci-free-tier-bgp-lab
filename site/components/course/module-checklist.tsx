'use client';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { quizPassed, setLessonDone, useProgress } from '@/lib/progress';
import type { LessonInfo } from '@/lib/course';
import { cn } from '@/lib/utils';
import { LevelBadge } from './level-badge';
import { ProgressBar } from './progress-bar';

export function ModuleChecklist({
  lessons,
  quizId,
  quizUrl,
}: {
  lessons: LessonInfo[];
  quizId: string;
  quizUrl: string;
}) {
  const progress = useProgress();
  const quiz = progress.quizzes[quizId];
  const passed = quizPassed(quiz);

  return (
    <div className="not-prose my-6 rounded-xl border bg-card p-5">
      <ProgressBar
        lessons={lessons.map((l) => l.id)}
        quizzes={[quizId]}
        label="Module progress"
        className="mb-4"
      />
      <ul className="flex flex-col divide-y">
        {lessons.map((lesson, i) => {
          const exercisesDone = progress.exercises[lesson.id]?.length ?? 0;
          return (
            <li key={lesson.id} className="flex items-center gap-3 py-3">
              <Checkbox
                checked={progress.lessons.includes(lesson.id)}
                onCheckedChange={(checked) => setLessonDone(lesson.id, checked)}
                aria-label={`Mark "${lesson.title}" as done`}
              />
              <span className="w-5 font-mono text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
              <a href={lesson.url} className="flex-1 font-medium hover:underline">
                {lesson.title}
              </a>
              {exercisesDone > 0 && (
                <Badge variant="outline" className="hidden font-mono text-[11px] sm:inline-flex">
                  {exercisesDone} ex. done
                </Badge>
              )}
              <LevelBadge level={lesson.level} className="hidden sm:inline-flex" />
              {lesson.labMinutes ? (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  ~{lesson.labMinutes}m lab
                </span>
              ) : (
                lesson.minutes && (
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {lesson.minutes}m
                  </span>
                )
              )}
            </li>
          );
        })}
        <li className="flex items-center gap-3 py-3">
          <Checkbox checked={passed} disabled aria-label="Module quiz passed" />
          <span className="w-5" />
          <a href={quizUrl} className="flex-1 font-medium hover:underline">
            Module quiz
          </a>
          <span
            className={cn(
              'font-mono text-xs',
              passed
                ? 'font-medium text-established'
                : quiz
                  ? 'font-medium text-connecting'
                  : 'text-muted-foreground',
            )}
          >
            {passed && quiz
              ? `Established · ${quiz.score}/${quiz.total}`
              : quiz
                ? `Active · ${quiz.score}/${quiz.total} (need 80%)`
                : 'not taken'}
          </span>
        </li>
      </ul>
    </div>
  );
}
