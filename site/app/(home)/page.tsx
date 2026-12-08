import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { course } from '@/course.config.mjs';
import { getModules } from '@/lib/course';
import { githubUrl } from '@/lib/shared';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BgpStates } from '@/components/course/bgp-states';
import { ProgressBar } from '@/components/course/progress-bar';
import { cn } from '@/lib/utils';
import { TerminalWindow } from '@/components/course/terminal-window';

const FACTS = [
  ['$0', 'Oracle Cloud Always Free'],
  ['2 VMs', 'on-prem CPE and a cloud router'],
  ['14', 'lessons with hands-on exercises'],
  ['3 clouds', 'OCI, with Azure and AWS mappings'],
];

export default function HomePage() {
  const modules = getModules();
  const first = modules.find((m) => m.published);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-6 py-16">
      <TerminalWindow title="student@lab: ~/course">
        <div className="flex flex-col gap-6 font-mono">
          <p className="text-sm text-muted-foreground">
            <span className="text-primary">$</span> ./idle-to-established --start
          </p>
          <BgpStates className="justify-start" />
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            {course.name}
            <span className="terminal-cursor" aria-hidden />
          </h1>
          <p className="max-w-2xl font-sans text-lg text-muted-foreground">
            {course.tagline}. Build a hybrid network on Oracle Cloud's free tier, then bring up, break and
            fix its BGP sessions, with FRR, Libreswan and plain Linux.
          </p>
          <div className="flex flex-wrap gap-3">
            {first && (
              <Link href={first.url} className={cn(buttonVariants({ size: 'lg' }), 'px-4')}>
                $ start the course
                <ArrowRight />
              </Link>
            )}
            <a href={githubUrl} className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'px-4')}>
              git clone the lab
            </a>
          </div>
        </div>
      </TerminalWindow>

      <section className="flex flex-col gap-3 font-mono text-sm">
        <p className="text-muted-foreground">
          <span className="text-primary">$</span> cat lab.facts
        </p>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {FACTS.map(([value, label]) => (
            <div key={label} className="rounded-md border bg-card p-4">
              <dt className="text-2xl font-semibold text-primary">{value}</dt>
              <dd className="text-xs text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-6">
        <div className="font-mono">
          <p className="text-sm text-muted-foreground">
            <span className="text-primary">$</span> ls ~/course
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">Modules</h2>
          <p className="font-sans text-muted-foreground">One layer of the lab per module, in the order you build it.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {modules.map((module) => {
            const card = (
              <Card
                className={cn(
                  'h-full transition-colors',
                  module.published ? 'hover:ring-established/50' : 'opacity-60',
                )}
              >
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      ~/{String(module.number).padStart(2, '0')}-{module.slug}/
                    </span>
                    {module.optional && <Badge variant="outline">Optional</Badge>}
                    {!module.published && <Badge variant="secondary">Coming soon</Badge>}
                  </div>
                  <CardTitle className="text-lg">{module.title}</CardTitle>
                  <CardDescription className="font-sans">{module.summary}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto text-xs text-muted-foreground">
                  {module.published ? (
                    <ProgressBar
                      lessons={module.lessons.map((l) => l.id)}
                      quizzes={[module.quizId]}
                      label={`${module.lessons.length} lessons + quiz`}
                    />
                  ) : (
                    `${module.lessons.length} ${module.lessons.length === 1 ? 'lesson' : 'lessons'}`
                  )}
                </CardContent>
              </Card>
            );
            return module.published ? (
              <Link key={module.slug} href={module.url}>
                {card}
              </Link>
            ) : (
              <div key={module.slug}>{card}</div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
