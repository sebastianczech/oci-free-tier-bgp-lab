'use client';
import { quizPassed, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

/**
 * Progress over a set of lessons and quizzes, drawn as an ASCII bar: [######......] 50%.
 * A passed quiz counts as one more step, so a module is only at 100% when its quiz is passed too.
 */
export function ProgressBar({
  lessons,
  quizzes = [],
  label,
  width = 20,
  className,
}: {
  lessons: string[];
  quizzes?: string[];
  label?: string;
  /** The bar's length in characters. */
  width?: number;
  className?: string;
}) {
  const progress = useProgress();
  const total = lessons.length + quizzes.length;
  const done =
    lessons.filter((l) => progress.lessons.includes(l)).length +
    quizzes.filter((q) => quizPassed(progress.quizzes[q])).length;
  const value = total === 0 ? 0 : Math.round((done / total) * 100);
  const filled = Math.round((value / 100) * width);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={cn('flex flex-col gap-1 font-mono text-xs', className)}
    >
      {label && <span className="text-muted-foreground">{label}</span>}
      <span className="flex items-center gap-2 whitespace-pre" aria-hidden>
        <span>
          <span className="text-muted-foreground">[</span>
          <span className={value === 100 ? 'text-established' : 'text-primary'}>{'#'.repeat(filled)}</span>
          <span className="text-muted-foreground/40">{'.'.repeat(width - filled)}</span>
          <span className="text-muted-foreground">]</span>
        </span>
        <span className="ms-auto tabular-nums">{String(value).padStart(3, ' ')}%</span>
      </span>
    </div>
  );
}
