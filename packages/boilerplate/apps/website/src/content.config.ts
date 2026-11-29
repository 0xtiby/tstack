import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({
    base: './src/content/blog',
    pattern: '*.{md,mdx}',
    generateId: ({ entry }) => {
      const id = entry.replace(/\.(md|mdx)$/, '');
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
        throw new Error(
          `Blog filename must be lower-case kebab-case: ${entry}`,
        );
      }
      return id;
    },
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string().trim().min(1),
      description: z.string().trim().min(1),
      date: z.iso.date(),
      author: z.string().trim().min(1),
      tags: z.array(z.string().trim().min(1)).default([]),
      draft: z.boolean().default(false),
      cover: z
        .object({ src: image(), alt: z.string().trim().min(1) })
        .optional(),
    }),
});

export const collections = { blog };
