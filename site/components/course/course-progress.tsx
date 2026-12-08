'use client';
import { ProgressBar } from './progress-bar';

/** Overall progress over the published modules, shown at the top of the sidebar. */
export function CourseProgress({ lessons, quizzes }: { lessons: string[]; quizzes: string[] }) {
  return (
    <div className="rounded-md border bg-card p-3 font-mono text-xs">
      <p className="mb-1.5">
        <span className="text-primary">$</span> progress --course
      </p>
      <ProgressBar lessons={lessons} quizzes={quizzes} width={22} />
    </div>
  );
}
