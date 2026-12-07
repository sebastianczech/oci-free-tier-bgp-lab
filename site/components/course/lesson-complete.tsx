'use client';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { setLessonDone, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

/** The button at the end of a lesson. A finished lesson is "Established". */
export function LessonComplete({ lesson }: { lesson: string }) {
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
      <Button
        variant={done ? 'outline' : 'default'}
        onClick={() => setLessonDone(lesson, !done)}
        aria-pressed={done}
      >
        {done ? <CheckCircle2 className="text-established" /> : <Circle />}
        {done ? 'Done' : 'Mark as done'}
      </Button>
    </div>
  );
}
