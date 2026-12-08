// Build-time view of the course: course.config.mjs joined with generated .source/lab-data.json.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { course, lessonId } from '@/course.config.mjs';

export type Level = 'beginner' | 'intermediate' | 'upper-intermediate' | 'advanced';

export type LabHost = 'cpe' | 'router-1' | 'laptop' | 'kind' | 'grafana' | 'oci';

export type LabCommand = {
  host: LabHost;
  code: string;
  lang: string;
  context?: string;
};

export type LabExercise = {
  id: string;
  title: string;
  commands: LabCommand[];
};

export type LabConfigFile = {
  path: string;
  lang: string;
  content: string;
  githubUrl: string;
};

export type LabDiagram = {
  src: string;
  darkSrc?: string;
  alt: string;
};

export type LessonLabData = {
  title?: string;
  articleTitle?: string;
  level?: Level;
  minutes?: number;
  labMinutes?: number;
  diagram?: string;
  source?: string;
  diagrams: LabDiagram[];
  exercises: LabExercise[];
  configs: LabConfigFile[];
};

export type LessonInfo = {
  id: string;
  slug: string;
  title: string;
  url: string;
  minutes?: number;
  labMinutes?: number;
  level?: Level;
  diagram?: string;
};

export type ModuleInfo = {
  slug: string;
  number: number;
  title: string;
  summary: string;
  optional: boolean;
  published: boolean;
  topologyIds: string[];
  url: string;
  quizId: string;
  quizUrl: string;
  lessons: LessonInfo[];
};

export type NavItem = {
  title: string;
  url: string;
  subtitle?: string;
};

let cachedLabData: Record<string, LessonLabData> | null = null;

function readAllLabData(): Record<string, LessonLabData> {
  if (!cachedLabData) {
    try {
      const file = path.join(process.cwd(), '.source/lab-data.json');
      cachedLabData = JSON.parse(readFileSync(file, 'utf8')) as Record<string, LessonLabData>;
    } catch {
      cachedLabData = {};
    }
  }
  return cachedLabData;
}

export function getLabData(id: string): LessonLabData {
  return readAllLabData()[id] ?? { diagrams: [], exercises: [], configs: [] };
}

export function getModules(): ModuleInfo[] {
  const allLab = readAllLabData();
  return course.modules.map((module, number) => ({
    slug: module.slug,
    number,
    title: module.title,
    summary: module.summary,
    optional: module.optional ?? false,
    published: module.published,
    topologyIds: module.topologyIds ?? [],
    url: `/docs/${module.slug}`,
    quizId: module.slug,
    quizUrl: `/docs/${module.slug}/quiz`,
    lessons: module.lessons.map((lesson) => {
      const id = lessonId(module.slug, lesson.slug);
      const data = allLab[id];
      return {
        id,
        slug: lesson.slug,
        title: data?.title ?? lesson.title ?? lesson.slug,
        url: `/docs/${module.slug}/${lesson.slug}`,
        minutes: data?.minutes,
        labMinutes: data?.labMinutes ?? lesson.labMinutes,
        level: data?.level,
        diagram: data?.diagram,
      };
    }),
  }));
}

export function getModule(slug: string): ModuleInfo | undefined {
  return getModules().find((module) => module.slug === slug);
}

export function getNextModule(slug: string): ModuleInfo | undefined {
  const published = getModules().filter((m) => m.published);
  const idx = published.findIndex((m) => m.slug === slug);
  return idx >= 0 ? published[idx + 1] : undefined;
}

/** Flat ordered list of every course page for Prev / Next navigation. */
export function getCourseNavSequence(): NavItem[] {
  const items: NavItem[] = [{ title: 'Course overview', url: '/docs' }];
  for (const mod of getModules().filter((m) => m.published)) {
    items.push({ title: `${mod.number}. ${mod.title}`, url: mod.url, subtitle: 'Module overview' });
    for (const lesson of mod.lessons) {
      items.push({ title: lesson.title, url: lesson.url, subtitle: `Module ${mod.number}` });
    }
    items.push({ title: `${mod.title} quiz`, url: mod.quizUrl, subtitle: `Module ${mod.number}` });
  }
  return items;
}

export function getPrevNext(currentUrl: string): { prev?: NavItem; next?: NavItem } {
  const clean = currentUrl.replace(/\/+$/, '') || '/';
  const seq = getCourseNavSequence();
  const idx = seq.findIndex((item) => item.url === clean);
  if (idx === -1) return {};
  return {
    prev: seq[idx - 1],
    next: seq[idx + 1],
  };
}
