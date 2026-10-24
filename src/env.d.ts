/// <reference types="astro/client" />

type Env = {
  /** SMTP server of the sending mailbox (wrangler.jsonc vars; default smtp.seznam.cz). */
  SMTP_HOST?: string;
  /** 465 (TLS) or 587 (STARTTLS); default 465. */
  SMTP_PORT?: string;
  /** Sending mailbox, also the From address (default noreply@bru-tech.cz). */
  SMTP_USER?: string;
  /** Mailbox password. Secret: `wrangler secret put SMTP_PASSWORD`. */
  SMTP_PASSWORD: string;
  /** Cloudflare Turnstile secret key. Optional — form falls back to honeypot + timing. */
  TURNSTILE_SECRET_KEY?: string;
};

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {}
}

interface ImportMetaEnv {
  readonly SMTP_HOST?: string;
  readonly SMTP_PORT?: string;
  readonly SMTP_USER?: string;
  readonly SMTP_PASSWORD?: string;
  readonly TURNSTILE_SECRET_KEY?: string;
  /** Public Cloudflare Turnstile site key, baked into the page at build time. */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
