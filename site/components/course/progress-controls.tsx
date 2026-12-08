'use client';
import { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Settings2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { exportProgress, importProgress, resetProgress } from '@/lib/progress';

/**
 * Popover + dialogs for exporting, importing, or resetting browser-stored course progress.
 */
export function ProgressControls({ compact = false }: { compact?: boolean }) {
  const [transferOpen, setTransferOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  function openExportImport() {
    setJsonText(exportProgress());
    setStatus(null);
    setCopied(false);
    setTransferOpen(true);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatus({ kind: 'error', text: 'Clipboard unavailable — copy the JSON manually.' });
    }
  }

  function handleDownload() {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'idle-to-established-progress.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport() {
    const res = importProgress(jsonText);
    if (res.ok) {
      setStatus({
        kind: 'ok',
        text: `Imported ${res.progress.lessons.length} lesson(s) and ${Object.keys(res.progress.quizzes).length} quiz result(s).`,
      });
    } else {
      setStatus({ kind: 'error', text: res.error });
    }
  }

  function handleReset() {
    resetProgress();
    setResetOpen(false);
  }

  return (
    <>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size={compact ? 'icon-xs' : 'xs'}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Progress settings"
            />
          }
        >
          <Settings2 className="size-3.5" />
          {!compact && <span>Manage</span>}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-60">
          <PopoverHeader>
            <PopoverTitle>Local progress</PopoverTitle>
            <p className="text-xs text-muted-foreground">
              Stored in this browser only. Transfer progress between devices as JSON.
            </p>
          </PopoverHeader>
          <div className="flex flex-col gap-1.5">
            <Button variant="outline" size="sm" className="justify-start" onClick={openExportImport}>
              <Upload className="size-3.5" />
              Export / Import JSON
            </Button>
            <Button variant="outline" size="sm" className="justify-start" onClick={handleDownload}>
              <Download className="size-3.5" />
              Download backup (.json)
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="justify-start"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw className="size-3.5" />
              Reset all progress
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Export or import progress</DialogTitle>
            <DialogDescription>
              Copy this JSON to back up your lessons, exercises and quiz scores, or paste a backup from another
              browser and click Import.
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={jsonText}
            onChange={(e) => {
              setJsonText(e.target.value);
              setStatus(null);
            }}
            rows={10}
            spellCheck={false}
            aria-label="Course progress JSON"
            className="w-full rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {status && (
            <p className={status.kind === 'ok' ? 'text-xs text-established' : 'text-xs text-destructive'}>
              {status.text}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={handleCopy}>
              {copied ? <Check className="size-3.5 text-established" /> : <Copy className="size-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </Button>
            <Button size="sm" onClick={handleImport}>
              Import JSON
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset all course progress?</DialogTitle>
            <DialogDescription>
              This clears every completed lesson, exercise checkbox and saved quiz score in this browser. You
              can export a JSON backup first if you might want them back.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" size="sm" onClick={handleReset}>
              <RotateCcw className="size-3.5" />
              Reset progress
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
