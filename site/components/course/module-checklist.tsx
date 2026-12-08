'use client';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';
import { quizPassed, setLessonDone, useProgress } from '@/lib/progress';
import type { LessonInfo } from '@/lib/course';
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

  return (
    <div className="not-prose my-6 rounded-xl border bg-card p-5">
      <ProgressBar
        lessons={lessons.map((l) => l.id)}
        quizzes={[quizId]}
        label="Module progress"
        className="mb-4"
      />
      <ul className="flex flex-col divide-y">
        {lessons.map((lesson, i) => (
          <li key={lesson.id} className="flex items-center gap-3 py-3">
            <Checkbox
              checked={progress.lessons.includes(lesson.id)}
              onCheckedChange={(checked) => setLessonDone(lesson.id, checked)}
              aria-label={`Mark "${lesson.title}" as done`}
            />
            <span className="w-5 text-sm text-muted-foreground tabular-nums">{i + 1}.</span>
            <Link href={lesson.url} className="flex-1 font-medium hover:underline">
              {lesson.title}
            </Link>
            <LevelBadge level={lesson.level} className="hidden sm:inline-flex" />
            {lesson.minutes && (
              <span className="text-xs text-muted-foreground tabular-nums">{lesson.minutes} min</span>
            )}
          </li>
        ))}
        <li className="flex items-center gap-3 py-3">
          <Checkbox checked={quizPassed(quiz)} disabled aria-label="Module quiz passed" />
          <span className="w-5" />
          <Link href={quizUrl} className="flex-1 font-medium hover:underline">
            Module quiz
          </Link>
          <span className="text-xs text-muted-foreground">
            {quiz ? `${quiz.score}/${quiz.total}` : 'not taken'}
          </span>
        </li>
      </ul>
    </div>
  );
}
