import { course } from '@/course.config.mjs';

export const appName = course.name;
export const docsRoute = '/docs';
export const gitConfig = course.repo;
export const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
export const githubBlobUrl = (repoPath: string) =>
  `${githubUrl}/blob/${gitConfig.branch}/${encodeURI(repoPath)}`;
