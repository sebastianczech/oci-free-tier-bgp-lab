import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { Clock } from 'lucide-react';
import { getPageImageUrl, gitConfig, githubUrl } from '@/lib/shared';
import { getModule } from '@/lib/course';
import { LevelBadge } from '@/components/course/level-badge';
import { LessonComplete } from '@/components/course/lesson-complete';

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const { body: MDX, toc } = await page.data.load();
  const markdownUrl = `/llms.mdx${page.url}.md`;
  const { lesson, level, minutes } = page.data;
  const module = page.data.module ? getModule(page.data.module) : undefined;

  // Lessons are generated from the articles, so "edit" points at the article, not the generated file.
  const sourcePath = page.data.source ?? `site/content/docs/${page.path}`;

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <p className="font-mono text-sm text-muted-foreground" aria-hidden>
        <span className="text-primary">student@lab</span>:<span className="text-connecting">~/course</span>$ cat{' '}
        {page.path}
      </p>
      {lesson && module && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            Module {module.number} · Lesson {page.data.order} of {module.lessons.length}
          </span>
          <LevelBadge level={level} />
          {minutes && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" />
              {minutes} min
            </span>
          )}
        </div>
      )}
      <DocsTitle>
        {page.data.title}
        <span className="terminal-cursor" aria-hidden />
      </DocsTitle>
      {/* A lesson's description is its first paragraph, so it is only used for metadata and search. */}
      {!lesson && <DocsDescription className="mb-0">{page.data.description}</DocsDescription>}
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`${githubUrl}/blob/${gitConfig.branch}/${encodeURI(sourcePath)}`}
        />
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
        {lesson && <LessonComplete lesson={lesson} />}
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<'/docs/[[...slug]]'>): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  };
}
