'use client';
import { LayoutList, Network } from 'lucide-react';
import type { ModuleInfo } from '@/lib/course';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { ProgressBar } from './progress-bar';
import { ProgressControls } from './progress-controls';
import { TopologyMap } from './topology-map';

function ModuleGrid({ modules }: { modules: ModuleInfo[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {modules.map((module) => {
        const card = (
          <Card
            className={cn(
              'h-full transition-colors',
              module.published ? 'hover:border-primary/40 hover:shadow-xs' : 'opacity-60',
            )}
          >
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted-foreground">
                  Module {String(module.number).padStart(2, '0')}
                </span>
                {!module.published && <Badge variant="secondary">Coming soon</Badge>}
              </div>
              <CardTitle className="text-lg">{module.title}</CardTitle>
              <CardDescription>{module.summary}</CardDescription>
            </CardHeader>
            <CardContent className="mt-auto text-xs text-muted-foreground">
              {module.published ? (
                <ProgressBar
                  lessons={module.lessons.map((l) => l.id)}
                  quizzes={[module.quizId]}
                  label={`${module.lessons.length} ${module.lessons.length === 1 ? 'lesson' : 'lessons'} + quiz`}
                />
              ) : (
                `${module.lessons.length} ${module.lessons.length === 1 ? 'lesson' : 'lessons'}`
              )}
            </CardContent>
          </Card>
        );
        return module.published ? (
          <a key={module.slug} href={module.url} className="block h-full">
            {card}
          </a>
        ) : (
          <div key={module.slug} className="h-full">
            {card}
          </div>
        );
      })}
    </div>
  );
}

/**
 * NOC Workbench section for the home page: unified course progress tracker
 * and a switchable Topology Map / Module List view.
 */
export function HomeWorkbench({ modules }: { modules: ModuleInfo[] }) {
  const published = modules.filter((m) => m.published);
  const totalLessons = published.reduce((n, m) => n + m.lessons.length, 0);

  return (
    <section className="flex flex-col gap-6">
      {/* Unified Course Progress Strip */}
      <div className="flex flex-col gap-2.5 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">Course progress</span>
          <ProgressControls />
        </div>
        <ProgressBar
          lessons={published.flatMap((m) => m.lessons.map((l) => l.id))}
          quizzes={published.map((m) => m.quizId)}
          label={`${published.length} modules · ${totalLessons} lessons + ${published.length} quizzes`}
        />
      </div>

      {/* Topology | List View Switcher */}
      <Tabs defaultValue="topology" className="gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Course map</h2>
            <p className="text-sm text-muted-foreground">
              Explore the lab topology layer by layer, or browse every module as a list.
            </p>
          </div>
          <TabsList>
            <TabsTrigger value="topology">
              <Network className="size-3.5" />
              Topology
            </TabsTrigger>
            <TabsTrigger value="list">
              <LayoutList className="size-3.5" />
              Module list
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="topology" className="flex flex-col gap-8">
          <TopologyMap modules={modules} />

          <div className="flex flex-col gap-3 pt-2">
            <h3 className="text-lg font-semibold tracking-tight">Modules</h3>
            <ModuleGrid modules={modules} />
          </div>
        </TabsContent>

        <TabsContent value="list" className="flex flex-col gap-4">
          <ModuleGrid modules={modules} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
