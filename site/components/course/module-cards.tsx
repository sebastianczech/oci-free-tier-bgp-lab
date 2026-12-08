import type { ModuleInfo } from '@/lib/course';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Published modules as clean cards, in course order. */
export function ModuleCards({ modules }: { modules: ModuleInfo[] }) {
  return (
    <div className="not-prose my-6 grid gap-3 sm:grid-cols-2">
      {modules
        .filter((m) => m.published)
        .map((m) => (
          <a key={m.slug} href={m.url} className="block h-full">
            <Card className="h-full transition-colors hover:border-primary/40 hover:shadow-xs">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    Module {String(m.number).padStart(2, '0')}
                  </span>
                </div>
                <CardTitle className="text-base">{m.title}</CardTitle>
                <CardDescription>{m.summary}</CardDescription>
              </CardHeader>
            </Card>
          </a>
        ))}
    </div>
  );
}
