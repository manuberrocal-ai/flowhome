import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { homeStartup } from './scripts/config/home-startup.mjs';
import { flowhomeEnvironment } from './scripts/config/astro-environment.mjs';
import { serializeSitemapEntry } from './scripts/config/sitemap-updates.mjs';

const sitemapExcludedPaths = new Set(['/account', '/cart', '/preferences', '/search']);

export default defineConfig({
  site: 'https://flowhome.dev',
  integrations: [
    flowhomeEnvironment(),
    homeStartup(),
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
    environments: { client: { build: {
      // Keep the shared browser helpers in one cacheable request. Page entry
      // points, consent initialization and the optional planner stay separate.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{
              name: 'buyer-tools',
              test: /\/src\/lib\/(?:amazon|amazon-options|buyer-budget|camera-intent|camera-kit|cart-client|cart-store|catalog-needs|cj-switchbot-link|compare-scope|fit-memory|garage-fit|local-offers|product-installation|product-thumbnails|room-index|room-routes|saved-setup|setup-plan|shopping-guard|shopping-limits|shopping-limits-bar|transfer-draft)\.(?:ts|js)$/,
            }],
          },
        },
      },
    } } },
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
