// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import cloudflare from '@astrojs/cloudflare';

import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // Odvozuje se z ní canonical, sitemap i absolutní URL OG obrázku
  site: 'https://bru-tech.cz',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()]
  },
  image: {
    service: { entrypoint: 'astro/assets/services/sharp' }
  },
  session: false,
  adapter: cloudflare({ imageService: 'compile' })
});
