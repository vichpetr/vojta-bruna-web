/// <reference types="astro/client" />

type Env = {
  /** Brevo transactional-email API key. Set via `wrangler secret put BREVO_API_KEY`. */
  BREVO_API_KEY: string;
  /** Cloudflare Turnstile secret key. Optional — form falls back to honeypot + timing. */
  TURNSTILE_SECRET_KEY?: string;
};

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {}
}

interface ImportMetaEnv {
  readonly BREVO_API_KEY?: string;
  readonly TURNSTILE_SECRET_KEY?: string;
  /** Public Cloudflare Turnstile site key, baked into the page at build time. */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
