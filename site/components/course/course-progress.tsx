'use client';
import { ProgressBar } from './progress-bar';
import { ProgressControls } from './progress-controls';

/** Overall progress over all published modules, shown at the top of the sidebar. */
export function CourseProgress({
  lessons,
  quizzes,
}: {
  lessons: string[];
  quizzes: string[];
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-tight">Course progress</span>
        <ProgressControls compact />
      </div>
      <ProgressBar lessons={lessons} quizzes={quizzes} label="All modules" />
    </div>
  );
}
