'use client';
import { quizPassed, useProgress } from '@/lib/progress';
import { cn } from '@/lib/utils';

/**
 * What a lesson or quiz shows in front of its name in the sidebar: a branch of the tree
 * (├─ or └─ for the last one) and its state, [x] done, [ ] to do, [?] a quiz not passed yet.
 */
export function SidebarStatus({ kind, id, last }: { kind: 'lesson' | 'quiz'; id: string; last: boolean }) {
  const progress = useProgress();
  const done = kind === 'lesson' ? progress.lessons.includes(id) : quizPassed(progress.quizzes[id]);

  return (
    <span className="-ms-1 inline-flex shrink-0 self-start font-mono leading-5 whitespace-pre" aria-hidden>
      <span className="text-muted-foreground/50">{last ? '└─ ' : '├─ '}</span>
      <span className={cn(done ? 'text-established' : 'text-muted-foreground')}>
        {done ? '[x]' : kind === 'quiz' ? '[?]' : '[ ]'}
      </span>
    </span>
  );
}
