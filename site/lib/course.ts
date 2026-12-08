// Server-side view of the course: course.config.mjs joined with the generated lesson pages.
import { course, lessonId } from '@/course.config.mjs';
import { source } from '@/lib/source';

export type Level = 'beginner' | 'intermediate' | 'upper-intermediate' | 'advanced';

export type LessonInfo = {
  id: string;
  title: string;
  url: string;
  minutes?: number;
  level?: Level;
};

export type ModuleInfo = {
  slug: string;
  number: number;
  title: string;
  summary: string;
  optional: boolean;
  published: boolean;
  url: string;
  quizId: string;
  quizUrl: string;
  lessons: LessonInfo[];
};

export function getModules(): ModuleInfo[] {
  return course.modules.map((module, number) => ({
    slug: module.slug,
    number,
    title: module.title,
    summary: module.summary,
    optional: module.optional ?? false,
    published: module.published,
    url: `/docs/${module.slug}`,
    quizId: module.slug,
    quizUrl: `/docs/${module.slug}/quiz`,
    lessons: module.lessons.map((lesson) => {
      const page = module.published ? source.getPage([module.slug, lesson.slug]) : undefined;
      return {
        id: lessonId(module.slug, lesson.slug),
        title: page?.data.title ?? lesson.title ?? lesson.slug,
        url: page?.url ?? '',
        minutes: page?.data.minutes,
        level: page?.data.level,
      };
    }),
  }));
}

export function getModule(slug: string): ModuleInfo | undefined {
  return getModules().find((module) => module.slug === slug);
}
