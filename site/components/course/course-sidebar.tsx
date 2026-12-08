'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Circle, ExternalLink, HelpCircle, Home, Menu, X } from 'lucide-react';
import type { ModuleInfo } from '@/lib/course';
import { quizPassed, useProgress } from '@/lib/progress';
import { githubUrl } from '@/lib/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CourseProgress } from './course-progress';

function normalizeUrl(url: string) {
  return url.replace(/\/+$/, '') || '/';
}

function SidebarNavContent({
  modules,
  currentPath,
  onNavigate,
}: {
  modules: ModuleInfo[];
  currentPath: string;
  onNavigate?: () => void;
}) {
  const progress = useProgress();
  const active = normalizeUrl(currentPath);
  const published = modules.filter((m) => m.published);

  const renderModule = (mod: ModuleInfo) => {
    const modActive = active === normalizeUrl(mod.url);
    const quizDone = quizPassed(progress.quizzes[mod.quizId]);
    const quizActive = active === normalizeUrl(mod.quizUrl);
    const moduleDone =
      mod.lessons.length > 0 &&
      mod.lessons.every((l) => progress.lessons.includes(l.id)) &&
      quizDone;

    return (
      <div key={mod.slug} className="flex flex-col gap-1">
        <a
          href={mod.url}
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors',
            modActive
              ? 'bg-sidebar-accent text-sidebar-accent-foreground'
              : 'text-sidebar-foreground hover:bg-sidebar-accent/60',
          )}
        >
          <span className="font-mono text-[11px] text-muted-foreground">{mod.number}.</span>
          <span className="min-w-0 flex-1 truncate">{mod.title}</span>
          {moduleDone && (
            <CheckCircle2
              className="size-3.5 shrink-0 text-established"
              aria-label="Module complete"
            />
          )}
        </a>

        <ul className="ml-2.5 flex flex-col gap-0.5 border-l border-sidebar-border pl-2.5">
          {mod.lessons.map((lesson) => {
            const done = progress.lessons.includes(lesson.id);
            const isActive = active === normalizeUrl(lesson.url);
            return (
              <li key={lesson.id}>
                <a
                  href={lesson.url}
                  onClick={onNavigate}
                  className={cn(
                    'flex items-start gap-2 rounded-md px-2 py-1.5 text-[13px] leading-snug transition-colors',
                    isActive
                      ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-established" aria-hidden />
                  ) : (
                    <Circle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/50" aria-hidden />
                  )}
                  <span className="flex-1">{lesson.title}</span>
                </a>
              </li>
            );
          })}
          <li>
            <a
              href={mod.quizUrl}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors',
                quizActive
                  ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                  : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
              )}
            >
              {quizDone ? (
                <CheckCircle2 className="size-3.5 shrink-0 text-established" aria-hidden />
              ) : (
                <HelpCircle className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
              )}
              <span>Module quiz</span>
            </a>
          </li>
        </ul>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <CourseProgress
        lessons={published.flatMap((m) => m.lessons.map((l) => l.id))}
        quizzes={published.map((m) => m.quizId)}
      />

      <nav aria-label="Course modules" className="flex flex-col gap-3">
        <a
          href="/docs"
          onClick={onNavigate}
          className={cn(
            'rounded-md px-2 py-1.5 text-xs font-semibold transition-colors',
            active === '/docs'
              ? 'bg-sidebar-accent text-sidebar-accent-foreground'
              : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
          )}
        >
          Course overview
        </a>

        <div className="flex flex-col gap-3">
          {published.map(renderModule)}
        </div>
      </nav>
    </div>
  );
}

export function CourseSidebar({
  modules,
  currentPath,
}: {
  modules: ModuleInfo[];
  currentPath: string;
}) {
  return <SidebarNavContent modules={modules} currentPath={currentPath} />;
}

export function MobileCourseMenu({
  modules,
  currentPath,
}: {
  modules: ModuleInfo[];
  currentPath: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 gap-1.5 px-2 text-xs sm:px-2.5"
        aria-label="Open course navigation"
        aria-expanded={open}
      >
        <Menu className="size-3.5" />
        <span className="hidden min-[380px]:inline">Modules</span>
      </Button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[45] flex lg:hidden" role="dialog" aria-modal="true" aria-label="Course navigation">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-xs"
              onClick={() => setOpen(false)}
              aria-hidden
            />
            <aside className="relative z-10 flex h-dvh w-80 max-w-[85vw] flex-col border-r bg-sidebar shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
                <span className="text-sm font-semibold">Course navigation</span>
                <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close navigation">
                  <X className="size-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain p-4">
                <SidebarNavContent
                  modules={modules}
                  currentPath={currentPath}
                  onNavigate={() => setOpen(false)}
                />
              </div>
              <div className="flex shrink-0 items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground">
                <a
                  href="/"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 hover:text-foreground"
                >
                  <Home className="size-3.5" />
                  Home
                </a>
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  GitHub
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </aside>
          </div>,
          document.body,
        )}
    </div>
  );
}
