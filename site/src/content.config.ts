import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const docs = defineCollection({
  loader: glob({ base: './content/docs', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    // Generated lessons receive these fields from scripts/sync-content.mjs
    lesson: z.string().optional(),
    module: z.string().optional(),
    order: z.number().optional(),
    level: z.enum(['beginner', 'intermediate', 'upper-intermediate', 'advanced']).optional(),
    minutes: z.number().optional(),
    labMinutes: z.number().optional(),
    diagram: z.string().optional(),
    source: z.string().optional(),
    articleTitle: z.string().optional(),
  }),
});

export const collections = { docs };
