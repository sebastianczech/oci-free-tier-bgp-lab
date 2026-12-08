'use client';
import type { ModuleInfo } from '@/lib/course';
import { quizPassed, useProgress } from '@/lib/progress';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type NextTarget = {
  href: string;
  label: string;
  hint?: string;
};

function resolveNextTarget(modules: ModuleInfo[], lessonsDone: string[], quizzes: Record<string, { score: number; total: number }>, hasProgress: boolean): NextTarget | null {
  const published = modules.filter((m) => m.published);
  const first = published[0];
  if (!first) return null;

  if (!hasProgress) {
    return { href: first.url, label: 'Start the course →' };
  }

  for (const mod of published) {
    const nextLesson = mod.lessons.find((lesson) => !lessonsDone.includes(lesson.id));
    if (nextLesson) {
      return {
        href: nextLesson.url,
        label: 'Continue the course →',
        hint: `Module ${mod.number}: ${nextLesson.title}`,
      };
    }
    if (!quizPassed(quizzes[mod.quizId])) {
      return {
        href: mod.quizUrl,
        label: 'Continue the course →',
        hint: `Module ${mod.number}: ${mod.title} quiz`,
      };
    }
  }

  return {
    href: '/docs',
    label: 'Review the course →',
    hint: 'All modules established',
  };
}

export function CourseCta({ modules }: { modules: ModuleInfo[] }) {
  const progress = useProgress();
  const hasProgress =
    progress.lessons.length > 0 ||
    Object.keys(progress.quizzes).length > 0 ||
    Object.keys(progress.exercises).length > 0;

  const target = resolveNextTarget(modules, progress.lessons, progress.quizzes, hasProgress);
  if (!target) return null;

  return (
    <a
      href={target.href}
      title={target.hint}
      className={cn(buttonVariants({ size: 'lg' }), 'px-5')}
    >
      {target.label}
    </a>
  );
}
