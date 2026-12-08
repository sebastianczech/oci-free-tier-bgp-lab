'use client';
import { quizPassed, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

/**
 * Progress over a set of lessons and quizzes.
 * A passed quiz counts as one more step, so a module is only at 100% when its quiz is passed too.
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
  /** Kept optional for backwards compatibility. */
  width?: number;
  className?: string;
}) {
  const progress = useProgress();
  const total = lessons.length + quizzes.length;
  const done =
    lessons.filter((l) => progress.lessons.includes(l)).length +
    quizzes.filter((q) => quizPassed(progress.quizzes[q])).length;
  const value = total === 0 ? 0 : Math.round((done / total) * 100);
  const complete = value === 100 && total > 0;

  return (
    <div
      role="progressbar"
      aria-label={label ?? 'Course progress'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={cn('flex flex-col gap-1.5', className)}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        {label ? <span className="text-muted-foreground">{label}</span> : <span />}
        <span className={cn('font-mono tabular-nums', complete ? 'font-semibold text-established' : 'text-muted-foreground')}>
          {done}/{total} · {value}%
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            complete ? 'bg-established' : value > 0 ? 'bg-connecting' : 'bg-transparent',
          )}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
