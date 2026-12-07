import { cn } from '@/lib/utils';

const STATES = ['Idle', 'Connect', 'Active', 'OpenSent', 'OpenConfirm', 'Established'];

/** The BGP finite state machine, which gives the course its name. */
export function BgpStates({ className }: { className?: string }) {
  return (
    <ol
      className={cn('flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 font-mono text-xs', className)}
      aria-label="BGP session states, from Idle to Established"
    >
      {STATES.map((state, i) => {
        const last = i === STATES.length - 1;
        return (
          <li key={state} className="flex items-center gap-1.5">
            <span
              className={cn(
                'rounded-md border px-2 py-1',
                last
                  ? 'border-established/50 bg-established/15 font-semibold text-established'
                  : i === 0
                    ? 'border-dashed text-muted-foreground'
                    : 'text-muted-foreground',
              )}
            >
              {state}
            </span>
            {!last && <span className="text-muted-foreground/60">→</span>}
          </li>
        );
      })}
    </ol>
  );
}
