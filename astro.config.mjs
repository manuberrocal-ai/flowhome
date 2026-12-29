import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { flowhomeEnvironment } from './scripts/config/astro-environment.mjs';
import { serializeSitemapEntry } from './scripts/config/sitemap-updates.mjs';

const sitemapExcludedPaths = new Set(['/account', '/cart', '/preferences', '/search']);

export default defineConfig({
  site: 'https://flowhome.dev',
  integrations: [
    flowhomeEnvironment(),
    sitemap({
      serialize: serializeSitemapEntry,
      filter: (page) => !sitemapExcludedPaths.has(new URL(page).pathname.replace(/\/+$/, '') || '/'),
    }),
    mdx(),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
    },
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
});
