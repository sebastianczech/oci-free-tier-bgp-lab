'use client';
// Course progress and UI preferences, kept in the browser's localStorage: no accounts, no backend.
import { useSyncExternalStore } from 'react';

export type QuizResult = { score: number; total: number };
export type Progress = {
  lessons: string[];
  quizzes: Record<string, QuizResult>;
  exercises: Record<string, string[]>;
};

const KEY = 'idle-to-established:progress:v1';
const EVENT = 'idle-to-established:progress';

const EMPTY: Progress = { lessons: [], quizzes: {}, exercises: {} };

let cachedRaw: string | null = null;
let cached: Progress = EMPTY;

function normalizeProgress(input: unknown): Progress {
  if (!input || typeof input !== 'object') return EMPTY;
  const raw = input as Partial<Progress>;

  const lessons = Array.isArray(raw.lessons)
    ? [...new Set(raw.lessons.filter((item): item is string => typeof item === 'string'))]
    : [];

  const quizzes: Record<string, QuizResult> = {};
  if (raw.quizzes && typeof raw.quizzes === 'object') {
    for (const [k, v] of Object.entries(raw.quizzes)) {
      if (
        v &&
        typeof v === 'object' &&
        typeof v.score === 'number' &&
        typeof v.total === 'number' &&
        Number.isFinite(v.score) &&
        Number.isFinite(v.total) &&
        v.total > 0 &&
        v.score >= 0
      ) {
        quizzes[k] = { score: Math.min(v.score, v.total), total: v.total };
      }
    }
  }

  const exercises: Record<string, string[]> = {};
  if (raw.exercises && typeof raw.exercises === 'object') {
    for (const [k, v] of Object.entries(raw.exercises)) {
      if (Array.isArray(v)) {
        const clean = [...new Set(v.filter((item): item is string => typeof item === 'string'))];
        if (clean.length > 0) exercises[k] = clean;
      }
    }
  }

  return { lessons, quizzes, exercises };
}

function read(): Progress {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    const parsed = raw ? (JSON.parse(raw) as unknown) : undefined;
    cached = normalizeProgress(parsed);
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(update: (current: Progress) => Progress) {
  try {
    const next = normalizeProgress(update(read()));
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(KEY, serialized);
    cachedRaw = serialized;
    cached = next;
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

function subscribe(onChange: () => void) {
  // `storage` fires for changes made in other tabs, EVENT for this one.
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function setLessonDone(lesson: string, done: boolean) {
  write((p) => ({
    ...p,
    lessons: done ? [...new Set([...p.lessons, lesson])] : p.lessons.filter((l) => l !== lesson),
  }));
}

export function setExerciseDone(lesson: string, exerciseId: string, done: boolean) {
  write((p) => {
    const current = p.exercises[lesson] ?? [];
    const next = done
      ? [...new Set([...current, exerciseId])]
      : current.filter((item) => item !== exerciseId);
    const exercises = { ...p.exercises };
    if (next.length > 0) exercises[lesson] = next;
    else delete exercises[lesson];
    return { ...p, exercises };
  });
}

export function toggleExercise(lesson: string, exerciseId: string) {
  const current = read().exercises[lesson] ?? [];
  setExerciseDone(lesson, exerciseId, !current.includes(exerciseId));
}

export function saveQuizResult(quiz: string, result: QuizResult) {
  write((p) => ({ ...p, quizzes: { ...p.quizzes, [quiz]: result } }));
}

export function resetProgress() {
  write(() => EMPTY);
}

export function exportProgress(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...read(),
    },
    null,
    2,
  );
}

export function importProgress(json: string): { ok: true; progress: Progress } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Expected a JSON object.' };
    }
    const candidate = parsed as Record<string, unknown>;
    if (!('lessons' in candidate) && !('quizzes' in candidate) && !('exercises' in candidate)) {
      return { ok: false, error: 'Missing lessons, quizzes, or exercises fields.' };
    }
    const normalized = normalizeProgress(parsed);
    write(() => normalized);
    return { ok: true, progress: normalized };
  } catch {
    return { ok: false, error: 'Invalid JSON format.' };
  }
}

/** Ratio helper resilient to changes in question count. */
export const quizRatio = (result?: QuizResult) =>
  result && result.total > 0 ? result.score / result.total : 0;

/** A quiz counts as passed when at least 80% of the answers are right. */
export const quizPassed = (result?: QuizResult) => quizRatio(result) >= 0.8;
