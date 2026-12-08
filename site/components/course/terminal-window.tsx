import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A terminal window: a bar with three dots and a title, then the contents. */
export function TerminalWindow({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('overflow-hidden rounded-lg border bg-card shadow-lg shadow-primary/5', className)}>
      <div className="flex items-center gap-2 border-b bg-muted px-3 py-2">
        <span className="size-2.5 rounded-full bg-[oklch(0.7_0.19_25)]" />
        <span className="size-2.5 rounded-full bg-[oklch(0.83_0.15_78)]" />
        <span className="size-2.5 rounded-full bg-[oklch(0.78_0.17_148)]" />
        <span className="flex-1 text-center font-mono text-xs text-muted-foreground">{title}</span>
        <span className="w-12" />
      </div>
      <div className="p-5 sm:p-8">{children}</div>
    </div>
  );
}
