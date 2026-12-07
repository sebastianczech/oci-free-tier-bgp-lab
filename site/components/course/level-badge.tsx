import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Level } from '@/lib/course';

// The same levels and colours as the 🟢🟡🟠🔴 markers in the README and the articles.
const LEVELS: Record<Level, { label: string; className: string }> = {
  beginner: { label: 'Beginner', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  intermediate: { label: 'Intermediate', className: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300' },
  'upper-intermediate': {
    label: 'Upper intermediate',
    className: 'bg-orange-500/15 text-orange-700 dark:text-orange-400',
  },
  advanced: { label: 'Advanced', className: 'bg-red-500/15 text-red-700 dark:text-red-400' },
};

export function LevelBadge({ level, className }: { level?: Level; className?: string }) {
  if (!level) return null;
  const { label, className: colours } = LEVELS[level];
  return (
    <Badge variant="secondary" className={cn(colours, className)}>
      {label}
    </Badge>
  );
}
