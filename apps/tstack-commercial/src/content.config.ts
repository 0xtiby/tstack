import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { docsCollection } from "@cloudflare/nimbus-docs/content";

export const collections = {
  guides: defineCollection(docsCollection({ base: "guides" })),
  legal: defineCollection({
    loader: glob({ base: "./src/content/legal", pattern: "**/*.md" }),
    schema: z.object({ title: z.string(), description: z.string() }),
  }),
  blog: defineCollection({
    loader: glob({ base: "./src/content/blog", pattern: "**/*.{md,mdx}" }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      tags: z.array(z.string()),
      draft: z.boolean().default(false),
    }),
  }),
};
