'use client';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  BookOpen,
  Check,
  Columns2,
  Copy,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  ListChecks,
  Maximize2,
  Network,
  Terminal,
} from 'lucide-react';
import type { LabDiagram, LabHost, LessonLabData, Level, ModuleInfo } from '@/lib/course';
import { toggleExercise, useProgress } from '@/lib/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { LevelBadge } from './level-badge';
import { TopologyMap } from './topology-map';

const HOST_META: Record<LabHost, { label: string; badgeClass: string; hint: string }> = {
  cpe: {
    label: 'cpe',
    badgeClass: 'border-flow-onprem/40 bg-flow-onprem/10 text-flow-onprem',
    hint: 'On-prem VM · 172.16.0.10 · AS 65010',
  },
  'router-1': {
    label: 'router-1',
    badgeClass: 'border-flow-ew/40 bg-flow-ew/10 text-flow-ew',
    hint: 'Hub NVA VM · 10.0.1.11 · AS 65020',
  },
  laptop: {
    label: 'laptop',
    badgeClass: 'border-border bg-muted text-foreground',
    hint: 'Local workstation (Terraform / SSH / curl)',
  },
  kind: {
    label: 'kind / kubectl',
    badgeClass: 'border-flow-out/40 bg-flow-out/10 text-flow-out',
    hint: 'Local kind cluster & bgp-lab-tor (AS 65100)',
  },
  grafana: {
    label: 'Grafana LogQL',
    badgeClass: 'border-flow-out/40 bg-flow-out/10 text-flow-out',
    hint: 'Grafana Cloud Logs Explore',
  },
  oci: {
    label: 'OCI Console',
    badgeClass: 'border-flow-in/40 bg-flow-in/10 text-flow-in',
    hint: 'Oracle Cloud Console / DRG',
  },
};

function DiagramImage({
  diagram,
  onClick,
  className,
}: {
  diagram: LabDiagram;
  onClick?: () => void;
  className?: string;
}) {
  if (!diagram.darkSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={diagram.src} alt={diagram.alt} onClick={onClick} className={className} />
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={diagram.src}
        alt={diagram.alt}
        loading="lazy"
        decoding="async"
        onClick={onClick}
        className={cn('diagram-light', className)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={diagram.darkSrc}
        alt={diagram.alt}
        loading="lazy"
        decoding="async"
        onClick={onClick}
        className={cn('diagram-dark', className)}
      />
    </>
  );
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <Button variant="ghost" size="xs" onClick={onCopy} className="h-6 px-2 font-mono text-[11px]">
      {copied ? <Check className="size-3 text-established" /> : <Copy className="size-3" />}
      {copied ? 'Copied' : label}
    </Button>
  );
}

const SPLIT_STORAGE_KEY = 'idle-to-established:split-left-pct';
const DEFAULT_SPLIT_PCT = 47;
const MIN_SPLIT_PCT = 32;
const MAX_SPLIT_PCT = 68;

function clampSplit(value: number) {
  return Math.min(MAX_SPLIT_PCT, Math.max(MIN_SPLIT_PCT, value));
}

export type LessonHeaderMeta = {
  title: string;
  moduleNumber: number;
  moduleUrl: string;
  order: number;
  lessonCount: number;
  level?: Level;
  minutes?: number;
  labMinutes?: number;
  githubUrl: string;
};

/**
 * Split-Pane Lab view for lesson pages.
 * - Header row includes the Split view / Reader toggle inline with the GitHub source link.
 * - Left pane: per-exercise checklist, lesson prose (click any diagram to zoom), completion button.
 * - Right pane (sticky on lg+): Diagram (+ zoom & topology map), By Host runbook, and Live Configs.
 */
export function LabWorkbench({
  lessonId,
  header,
  labData,
  modules,
  children,
}: {
  lessonId: string;
  header: LessonHeaderMeta;
  labData: LessonLabData;
  modules: ModuleInfo[];
  children: ReactNode;
}) {
  const [viewMode, setViewMode] = useState<'split' | 'reader'>('split');
  const [mobilePane, setMobilePane] = useState<'lesson' | 'workbench'>('lesson');
  const [leftPct, setLeftPct] = useState(DEFAULT_SPLIT_PCT);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [selectedHost, setSelectedHost] = useState<LabHost | 'all'>('all');
  const [selectedConfigIdx, setSelectedConfigIdx] = useState(0);
  const [zoomDiagram, setZoomDiagram] = useState<LabDiagram | null>(null);
  const [topologyOpen, setTopologyOpen] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SPLIT_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed)) setLeftPct(clampSplit(parsed));
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  function updateSplit(next: number) {
    const clamped = clampSplit(next);
    setLeftPct(clamped);
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(Math.round(clamped * 10) / 10));
    } catch {
      // Ignore storage errors.
    }
  }

  function onDividerPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingSplit(true);
  }

  function onDividerPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingSplit) return;
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    updateSplit(pct);
  }

  function onDividerPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingSplit) return;
    setDraggingSplit(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  const progress = useProgress();
  const doneExercises = progress.exercises[lessonId] ?? [];

  const allCommands = labData.exercises.flatMap((ex) =>
    ex.commands.map((cmd, idx) => ({
      ...cmd,
      exerciseId: ex.id,
      exerciseTitle: ex.title,
      key: `${ex.id}-${idx}`,
    })),
  );

  const availableHosts = [...new Set(allCommands.map((c) => c.host))];
  const visibleCommands =
    selectedHost === 'all' ? allCommands : allCommands.filter((c) => c.host === selectedHost);

  const activeConfig = labData.configs[selectedConfigIdx] ?? labData.configs[0];
  const hasWorkbenchData =
    labData.diagrams.length > 0 || allCommands.length > 0 || labData.configs.length > 0;

  const defaultTab =
    labData.diagrams.length > 0
      ? 'diagram'
      : allCommands.length > 0
        ? 'runbook'
        : 'configs';

  const workbenchPanel = (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <Tabs defaultValue={defaultTab} className="gap-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
          <TabsList className="h-8">
            <TabsTrigger value="diagram" className="text-xs">
              <ImageIcon className="size-3.5" />
              Diagram
              {labData.diagrams.length > 1 && (
                <span className="font-mono text-[10px] text-muted-foreground">({labData.diagrams.length})</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="runbook" className="text-xs">
              <Terminal className="size-3.5" />
              By Host
              {allCommands.length > 0 && (
                <span className="font-mono text-[10px] text-muted-foreground">({allCommands.length})</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="configs" className="text-xs">
              <FileCode2 className="size-3.5" />
              Live Configs
              {labData.configs.length > 0 && (
                <span className="font-mono text-[10px] text-muted-foreground">({labData.configs.length})</span>
              )}
            </TabsTrigger>
          </TabsList>

          <Button
            variant="ghost"
            size="xs"
            onClick={() => setTopologyOpen(true)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            <Network className="size-3.5" />
            <span className="hidden sm:inline">Full topology</span>
          </Button>
        </div>

        {/* TAB 1: DIAGRAM */}
        <TabsContent value="diagram" className="m-0 max-h-[calc(100vh-11rem)] overflow-y-auto p-4">
          {labData.diagrams.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No lesson diagram attached. Open the full lab topology above.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {labData.diagrams.map((d) => (
                <figure key={d.src} className="flex flex-col gap-2">
                  <div className="diagram-sheet group relative overflow-hidden p-2">
                    <DiagramImage
                      diagram={d}
                      onClick={() => setZoomDiagram(d)}
                      className="h-auto w-full cursor-zoom-in rounded-md"
                    />
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => setZoomDiagram(d)}
                      className="absolute top-3 right-3 shadow-xs opacity-90 hover:opacity-100"
                    >
                      <Maximize2 className="size-3" />
                      Zoom
                    </Button>
                  </div>
                  {d.alt && (
                    <figcaption className="text-xs leading-relaxed text-muted-foreground">{d.alt}</figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: RUNBOOK / BY HOST */}
        <TabsContent value="runbook" className="m-0 flex max-h-[calc(100vh-11rem)] flex-col overflow-hidden">
          {allCommands.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              No shell commands extracted for this lesson. Check the Live Configs tab for Terraform manifests.
            </p>
          ) : (
            <>
              {/* Host Filter Bar */}
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-muted/25 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setSelectedHost('all')}
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                    selectedHost === 'all'
                      ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                      : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  All hosts ({allCommands.length})
                </button>
                {availableHosts.map((host) => {
                  const meta = HOST_META[host];
                  const count = allCommands.filter((c) => c.host === host).length;
                  const active = selectedHost === host;
                  return (
                    <button
                      key={host}
                      type="button"
                      title={meta.hint}
                      onClick={() => setSelectedHost(host)}
                      className={cn(
                        'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                        active
                          ? meta.badgeClass
                          : 'border-border/60 bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {meta.label} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Command Cards */}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
                {visibleCommands.map((cmd) => {
                  const meta = HOST_META[cmd.host];
                  const exDone = doneExercises.includes(cmd.exerciseId);
                  return (
                    <div
                      key={cmd.key}
                      className={cn(
                        'overflow-hidden rounded-lg border bg-background transition-opacity',
                        exDone && 'opacity-70',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/35 px-3 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge variant="outline" className={cn('font-mono text-[10px]', meta.badgeClass)}>
                            {meta.label}
                          </Badge>
                          <span className="truncate text-[11px] font-medium text-muted-foreground">
                            {cmd.exerciseTitle}
                          </span>
                        </div>
                        <CopyButton text={cmd.code} />
                      </div>
                      {cmd.context && (
                        <p className="border-b bg-muted/15 px-3 py-1.5 text-[11px] text-muted-foreground">
                          {cmd.context}
                        </p>
                      )}
                      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-foreground">
                        <code>{cmd.code}</code>
                      </pre>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </TabsContent>

        {/* TAB 3: LIVE CONFIGS */}
        <TabsContent value="configs" className="m-0 flex max-h-[calc(100vh-11rem)] flex-col overflow-hidden">
          {labData.configs.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              No repository config files mapped to this lesson.
            </p>
          ) : (
            <>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-muted/25 px-3 py-2">
                {labData.configs.map((cfg, idx) => (
                  <button
                    key={cfg.path}
                    type="button"
                    onClick={() => setSelectedConfigIdx(idx)}
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                      idx === selectedConfigIdx
                        ? 'border-primary/40 bg-card font-medium text-foreground shadow-2xs'
                        : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {cfg.path}
                  </button>
                ))}
              </div>
              {activeConfig && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-1.5">
                    <span className="truncate font-mono text-[11px] text-muted-foreground">
                      {activeConfig.path}
                    </span>
                    <div className="flex items-center gap-1">
                      <CopyButton text={activeConfig.content} label="Copy file" />
                      <a
                        href={activeConfig.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        GitHub
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                  <pre className="flex-1 overflow-auto bg-background p-3.5 font-mono text-xs leading-relaxed text-foreground">
                    <code>{activeConfig.content}</code>
                  </pre>
                </div>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Lesson Header + inline Split/Reader toggle (no wasted extra row) */}
      <header className="flex flex-col gap-3 border-b pb-5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <a href={header.moduleUrl} className="hover:text-foreground">
            <Badge variant="outline" className="font-mono text-xs">
              Module {header.moduleNumber} · Lesson {header.order}/{header.lessonCount}
            </Badge>
          </a>
          <LevelBadge level={header.level} />
          {header.minutes && <span className="font-mono text-xs">{header.minutes}m read</span>}
          {header.labMinutes && <span className="font-mono text-xs">· ~{header.labMinutes}m lab</span>}
        </div>

        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{header.title}</h1>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1" data-pagefind-ignore>
          <a
            href={header.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            View source on GitHub ↗
          </a>

          {hasWorkbenchData && (
            <>
              <div className="hidden lg:flex">
                <ToggleGroup
                  value={[viewMode]}
                  onValueChange={(values) => {
                    const next = values[0] as 'split' | 'reader' | undefined;
                    if (next) setViewMode(next);
                  }}
                  variant="outline"
                  size="sm"
                  spacing={0}
                >
                  <ToggleGroupItem value="split" className="h-7 px-2.5 text-xs">
                    <Columns2 className="size-3.5" />
                    Split view
                  </ToggleGroupItem>
                  <ToggleGroupItem value="reader" className="h-7 px-2.5 text-xs">
                    <BookOpen className="size-3.5" />
                    Reader
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="flex lg:hidden">
                <ToggleGroup
                  value={[mobilePane]}
                  onValueChange={(values) => {
                    const next = values[0] as 'lesson' | 'workbench' | undefined;
                    if (next) setMobilePane(next);
                  }}
                  variant="outline"
                  size="sm"
                  spacing={0}
                >
                  <ToggleGroupItem value="lesson" className="h-7 px-2.5 text-xs">
                    Lesson
                  </ToggleGroupItem>
                  <ToggleGroupItem value="workbench" className="h-7 px-2.5 text-xs">
                    Lab panel
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Split-Pane Grid */}
      <div
        ref={splitContainerRef}
        style={{ '--split-left': `${leftPct}%` } as CSSProperties}
        className={cn(
          'grid items-start',
          viewMode === 'split' && hasWorkbenchData
            ? 'gap-6 lg:gap-0 lg:grid-cols-[minmax(0,var(--split-left))_20px_minmax(0,calc(100%-var(--split-left)-20px))]'
            : 'w-full max-w-5xl grid-cols-1 gap-6',
          draggingSplit && 'select-none',
        )}
      >
        {/* LEFT PANE: Exercise Checklist + Lesson Prose */}
        <div className={cn('min-w-0', mobilePane === 'workbench' && 'hidden lg:block')}>
          {/* Interactive Exercise Checklist */}
          {labData.exercises.length > 0 && (
            <div className="mb-6 rounded-xl border bg-card p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <ListChecks className="size-3.5 text-primary" />
                  Hands-on exercises
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {doneExercises.filter((id) => labData.exercises.some((e) => e.id === id)).length}/
                  {labData.exercises.length} done
                </span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {labData.exercises.map((ex) => {
                  const checked = doneExercises.includes(ex.id);
                  return (
                    <li key={ex.id} className="flex items-center gap-2.5 text-sm">
                      <Checkbox
                        id={`ex-${ex.id}`}
                        checked={checked}
                        onCheckedChange={() => toggleExercise(lessonId, ex.id)}
                      />
                      <label
                        htmlFor={`ex-${ex.id}`}
                        className={cn(
                          'flex-1 cursor-pointer select-none',
                          checked && 'text-muted-foreground line-through',
                        )}
                      >
                        {ex.title}
                      </label>
                      <a
                        href={`#${ex.id}`}
                        className="font-mono text-[11px] text-muted-foreground hover:text-primary hover:underline"
                      >
                        jump
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Rendered MDX Lesson Body — clicking any diagram opens the zoom lightbox */}
          <div
            className="prose min-w-0 max-w-none"
            onClick={(e) => {
              const target = e.target;
              if (target instanceof HTMLImageElement && target.src) {
                const pair = target.closest('[data-diagram-light]');
                const lightSrc =
                  pair?.getAttribute('data-diagram-light') || target.getAttribute('src') || target.src;
                const darkSrc = pair?.getAttribute('data-diagram-dark') || undefined;
                setZoomDiagram({ src: lightSrc, darkSrc, alt: target.alt || '' });
              }
            }}
          >
            {children}
          </div>
        </div>

        {/* DESKTOP SPLIT RESIZE HANDLE */}
        {viewMode === 'split' && hasWorkbenchData && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize lesson and lab panels (double-click to reset)"
            aria-valuenow={Math.round(leftPct)}
            aria-valuemin={MIN_SPLIT_PCT}
            aria-valuemax={MAX_SPLIT_PCT}
            tabIndex={0}
            title="Drag to resize panels · Double-click to reset"
            onPointerDown={onDividerPointerDown}
            onPointerMove={onDividerPointerMove}
            onPointerUp={onDividerPointerUp}
            onPointerCancel={onDividerPointerUp}
            onDoubleClick={() => updateSplit(DEFAULT_SPLIT_PCT)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                updateSplit(leftPct - 2);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                updateSplit(leftPct + 2);
              } else if (e.key === 'Home') {
                e.preventDefault();
                updateSplit(DEFAULT_SPLIT_PCT);
              }
            }}
            className="group hidden h-full min-h-[240px] cursor-col-resize items-stretch justify-center self-stretch focus-visible:outline-none lg:flex"
          >
            <div
              className={cn(
                'my-1 w-1 rounded-full transition-colors',
                draggingSplit
                  ? 'bg-primary/70'
                  : 'bg-border/60 group-hover:bg-primary/50 group-focus-visible:bg-primary',
              )}
            />
          </div>
        )}

        {/* RIGHT PANE: Sticky Workbench Panel */}
        {hasWorkbenchData && (
          <aside
            aria-label="Lab workbench"
            className={cn(
              'min-w-0',
              viewMode === 'split'
                ? mobilePane === 'workbench'
                  ? 'block'
                  : 'hidden lg:sticky lg:top-20 lg:block'
                : mobilePane === 'workbench'
                  ? 'block lg:hidden'
                  : 'hidden',
            )}
          >
            {workbenchPanel}
          </aside>
        )}
      </div>

      {/* Diagram Lightbox Zoom Dialog */}
      <Dialog open={!!zoomDiagram} onOpenChange={(open) => !open && setZoomDiagram(null)}>
        <DialogContent className="max-h-[94vh] w-[94vw] max-w-[94vw] overflow-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>Lesson diagram</DialogTitle>
            {zoomDiagram?.alt && <DialogDescription>{zoomDiagram.alt}</DialogDescription>}
          </DialogHeader>
          {zoomDiagram && (
            <div className="diagram-sheet p-3">
              <DiagramImage diagram={zoomDiagram} className="h-auto w-full rounded" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Full Lab Topology Quick-View Dialog */}
      <Dialog open={topologyOpen} onOpenChange={setTopologyOpen}>
        <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Lab Topology Reference</DialogTitle>
            <DialogDescription>
              Full IP, CIDR, ASN and layer overview across On-prem VCN, DRG, Hub VCN, Tailscale, Grafana and kind.
            </DialogDescription>
          </DialogHeader>
          <TopologyMap modules={modules} compact />
        </DialogContent>
      </Dialog>
    </div>
  );
}
