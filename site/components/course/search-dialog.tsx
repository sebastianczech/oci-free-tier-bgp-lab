'use client';
import { useEffect, useRef, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type PagefindResult = {
  id: string;
  data: () => Promise<{
    url: string;
    excerpt: string;
    meta?: { title?: string };
  }>;
};

type PagefindModule = {
  init?: () => Promise<void>;
  search: (query: string) => Promise<{ results: PagefindResult[] }>;
};

type SearchHit = {
  id: string;
  url: string;
  title: string;
  excerpt: string;
};

let pagefindPromise: Promise<PagefindModule | null> | null = null;

function loadPagefind(): Promise<PagefindModule | null> {
  if (!pagefindPromise) {
    pagefindPromise = (async () => {
      try {
        const importer = new Function('p', 'return import(p)') as (p: string) => Promise<PagefindModule>;
        const pf = await importer('/pagefind/pagefind.js');
        if (pf.init) await pf.init();
        return pf;
      } catch {
        return null;
      }
    })();
  }
  return pagefindPromise;
}

/**
 * Pagefind-powered static search dialog (Cmd+K / Ctrl+K).
 */
export function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      const pf = await loadPagefind();
      if (cancelled) return;
      if (!pf) {
        setUnavailable(true);
        setLoading(false);
        return;
      }
      setUnavailable(false);
      try {
        const res = await pf.search(trimmed);
        const top = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
        if (cancelled) return;
        setHits(
          top.map((item, idx) => ({
            id: `${item.url}-${idx}`,
            url: item.url,
            title: item.meta?.title || item.url,
            excerpt: item.excerpt,
          })),
        );
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 gap-2 px-2.5 text-muted-foreground hover:text-foreground"
        aria-label="Search course"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline text-xs">Search…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-0 overflow-hidden sm:max-w-xl" showCloseButton={false}>
          <DialogHeader className="sr-only">
            <DialogTitle>Search course</DialogTitle>
            <DialogDescription>Search lessons, exercises, commands and quizzes.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 border-b px-3.5 py-2.5">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search BGP, Libreswan, DRG, BFD, Calico…"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <Button variant="ghost" size="xs" onClick={() => setOpen(false)} className="font-mono text-[11px]">
              ESC
            </Button>
          </div>

          <div className="max-h-96 overflow-y-auto p-2">
            {unavailable ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Pagefind search index is generated on build. Run <code className="font-mono">npm run build</code>{' '}
                and preview <code className="font-mono">out/</code> to test full-text search.
              </p>
            ) : !query.trim() ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Type a keyword — e.g. <code className="font-mono">vti1</code>,{' '}
                <code className="font-mono">maximum-prefix</code>, <code className="font-mono">rp_filter</code>, or{' '}
                <code className="font-mono">Azure Route Server</code>.
              </p>
            ) : loading ? (
              <p className="p-4 text-center text-xs text-muted-foreground">Searching…</p>
            ) : hits.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                No matches for &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {hits.map((hit) => (
                  <li key={hit.id}>
                    <a
                      href={hit.url}
                      onClick={() => setOpen(false)}
                      className="flex flex-col gap-1 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted"
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <FileText className="size-3.5 shrink-0 text-primary" />
                        {hit.title}
                      </span>
                      <span
                        className="line-clamp-2 text-xs text-muted-foreground [&_mark]:rounded-xs [&_mark]:bg-primary/20 [&_mark]:px-0.5 [&_mark]:text-foreground"
                        dangerouslySetInnerHTML={{ __html: hit.excerpt }}
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
