'use client';
import { quizPassed, useProgress } from '@/lib/progress';
import { Progress, ProgressLabel, ProgressValue } from '@/components/ui/progress';

/**
 * Progress over a set of lessons and quizzes. A passed quiz counts as one more step,
 * so a module is only at 100% when its quiz is passed too.
 */
export function ProgressBar({
  lessons,
  quizzes = [],
  label,
  className,
}: {
  lessons: string[];
  quizzes?: string[];
  label?: string;
  className?: string;
}) {
  const progress = useProgress();
  const total = lessons.length + quizzes.length;
  const done =
    lessons.filter((l) => progress.lessons.includes(l)).length +
    quizzes.filter((q) => quizPassed(progress.quizzes[q])).length;
  const value = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <Progress value={value} className={className}>
      {label && <ProgressLabel className="text-xs text-muted-foreground">{label}</ProgressLabel>}
      <ProgressValue className="text-xs" />
    </Progress>
  );
}
