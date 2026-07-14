/// <reference types="astro/client" />

type Env = {
  /** Brevo transactional-email API key. Set via `wrangler secret put BREVO_API_KEY`. */
  BREVO_API_KEY: string;
};

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {}
}

interface ImportMetaEnv {
  readonly BREVO_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
