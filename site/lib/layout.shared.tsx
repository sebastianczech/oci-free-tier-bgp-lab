import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, githubUrl } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="inline-flex items-center gap-2 font-semibold">
          <span className="size-2 rounded-full bg-established shadow-[0_0_8px_var(--established)]" aria-hidden />
          {appName}
        </span>
      ),
    },
    links: [{ text: 'Course', url: '/docs', active: 'nested-url' }],
    githubUrl,
  };
}
