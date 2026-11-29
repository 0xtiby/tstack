import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { seo } from './seo.config.mjs';

export default defineConfig({
  output: 'static',
  site: seo.site,
  trailingSlash: 'never',
  integrations: [mdx(), ...(seo.indexable ? [sitemap()] : [])],
  vite: {
    define: { 'import.meta.env.SITE_INDEXABLE': JSON.stringify(seo.indexable) },
  },
});
