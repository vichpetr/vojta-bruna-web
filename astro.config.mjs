// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import cloudflare from '@astrojs/cloudflare';

import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // TODO: nahradit skutečnou produkční doménou (odvozuje se z ní canonical, sitemap i OG obrázek)
  site: 'https://brutech.cz',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()]
  },
  image: {
    service: { entrypoint: 'astro/assets/services/sharp' }
  },
  adapter: cloudflare()
});
