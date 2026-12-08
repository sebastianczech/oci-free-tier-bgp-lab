'use client';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { setLessonDone, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

type NextLink = {
  title: string;
  url: string;
};

/** The button at the end of a lesson. A finished lesson is "Established". */
export function LessonComplete({ lesson, next }: { lesson: string; next?: NextLink }) {
  const done = useProgress().lessons.includes(lesson);

  return (
    <div
      className={cn(
        'not-prose mt-10 flex flex-col gap-3 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between',
        done ? 'border-established/40 bg-established/10' : 'bg-card',
      )}
    >
      <div>
        <p className="font-medium">{done ? 'Session established' : 'Finished the exercises?'}</p>
        <p className="text-sm text-muted-foreground">
          {done
            ? 'This lesson counts towards your module progress.'
            : 'Mark the lesson as done to track your progress. It is saved in this browser only.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={done ? 'outline' : 'default'}
          onClick={() => setLessonDone(lesson, !done)}
          aria-pressed={done}
        >
          {done ? <CheckCircle2 className="text-established" /> : <Circle />}
          {done ? 'Done' : 'Mark as done'}
        </Button>
        {done && next && (
          <a href={next.url} className={buttonVariants({ variant: 'default' })}>
            Next: {next.title}
            <ArrowRight className="size-4" />
          </a>
        )}
      </div>
    </div>
  );
}
