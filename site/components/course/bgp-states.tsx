'use client';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const STATES = [
  { name: 'Idle', hint: 'No TCP attempt yet — admin shutdown, missing route, or prefix limit hit.' },
  { name: 'Connect', hint: 'Waiting for the TCP 3-way handshake on port 179 to succeed.' },
  { name: 'Active', hint: 'TCP connection failed; router keeps retrying to reach the peer.' },
  { name: 'OpenSent', hint: 'TCP is up and BGP OPEN was sent; waiting for peer parameters (ASN, hold time).' },
  { name: 'OpenConfirm', hint: 'OPEN messages matched; waiting for the first Keepalive.' },
  { name: 'Established', hint: 'Session is up — prefixes and UPDATEs are actively exchanged.' },
] as const;

/** The BGP finite state machine, which gives the course its name. */
export function BgpStates({ className }: { className?: string }) {
  return (
    <TooltipProvider delay={150}>
      <ol
        className={cn('flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 font-mono text-xs', className)}
        aria-label="BGP session states, from Idle to Established"
      >
        {STATES.map((state, i) => {
          const last = i === STATES.length - 1;
          const active = state.name === 'Connect' || state.name === 'Active';
          return (
            <li key={state.name} className="flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      className={cn(
                        'cursor-help rounded-md border px-2 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        last
                          ? 'border-established/50 bg-established/15 font-semibold text-established'
                          : active
                            ? 'border-connecting/40 bg-connecting/10 text-connecting'
                            : i === 0
                              ? 'border-dashed text-muted-foreground hover:text-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                      )}
                    />
                  }
                >
                  {state.name}
                </TooltipTrigger>
                <TooltipContent side="bottom">{state.hint}</TooltipContent>
              </Tooltip>
              {!last && (
                <span className="text-muted-foreground/50" aria-hidden>
                  →
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </TooltipProvider>
  );
}
