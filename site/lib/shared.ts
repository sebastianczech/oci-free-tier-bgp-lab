import { createGetUrl } from 'fumadocs-core/source';
import { course } from '@/course.config.mjs';

export const appName = course.name;
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

export const gitConfig = course.repo;
export const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
