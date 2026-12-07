import { llms, loader } from 'fumadocs-core/source';
import { docsRoute } from './shared';
import { defineDocs } from 'fumadocs-mdx/macro';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    // Lessons get these fields from scripts/sync-content.mjs; hand-written pages leave them out.
    schema: pageSchema.extend({
      lesson: z.string().optional(),
      module: z.string().optional(),
      order: z.number().optional(),
      level: z.enum(['beginner', 'intermediate', 'upper-intermediate', 'advanced']).optional(),
      minutes: z.number().optional(),
      source: z.string().optional(),
      articleTitle: z.string().optional(),
    }),
    // The articles use languages Shiki doesn't ship (logql, alloy): show those as plain text.
    mdxOptions: applyMdxPreset({
      rehypeCodeOptions: { fallbackLanguage: 'plaintext' },
    }),
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  plugins: [],
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
  // link to the files under `/llms.mdx`
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});
