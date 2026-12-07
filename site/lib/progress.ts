'use client';
// Course progress, kept in the browser's localStorage: no accounts, no backend.
import { useSyncExternalStore } from 'react';

export type QuizResult = { score: number; total: number };
export type Progress = {
  lessons: string[];
  quizzes: Record<string, QuizResult>;
};

const KEY = 'idle-to-established:progress:v1';
const EVENT = 'idle-to-established:progress';
const EMPTY: Progress = { lessons: [], quizzes: {} };

let cachedRaw: string | null = null;
let cached: Progress = EMPTY;

function read(): Progress {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<Progress>) : {};
    cached = { lessons: parsed.lessons ?? [], quizzes: parsed.quizzes ?? {} };
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(update: (current: Progress) => Progress) {
  window.localStorage.setItem(KEY, JSON.stringify(update(read())));
  window.dispatchEvent(new Event(EVENT));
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

export function saveQuizResult(quiz: string, result: QuizResult) {
  write((p) => ({ ...p, quizzes: { ...p.quizzes, [quiz]: result } }));
}

export function resetProgress() {
  write(() => EMPTY);
}

/** A quiz counts as passed when at least 80% of the answers are right. */
export const quizPassed = (result?: QuizResult) => !!result && result.score / result.total >= 0.8;
