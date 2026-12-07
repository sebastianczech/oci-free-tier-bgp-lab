'use client';
import { ProgressBar } from './progress-bar';

/** Overall progress over the published modules, shown at the top of the sidebar. */
export function CourseProgress({ lessons, quizzes }: { lessons: string[]; quizzes: string[] }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <ProgressBar lessons={lessons} quizzes={quizzes} label="Course progress" />
    </div>
  );
}
