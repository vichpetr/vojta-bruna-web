/// <reference types="astro/client" />

type Env = WorkerBindings & {
  /** Statické soubory buildu; binding doplňuje adaptér Astro. */
  ASSETS?: { fetch(request: Request): Promise<Response> };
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

  /** D1 databáze administrace a CRM (brutech-crm). Bez ní běží web dál, jen /admin ukáže chybu. */
  DB?: D1Database;
  /** Přihlášení přes Seznam: ID klienta z vyvojari.seznam.cz. Secret. */
  SEZNAM_CLIENT_ID?: string;
  /** Přihlášení přes Seznam: OAuth tajemství. Secret. */
  SEZNAM_CLIENT_SECRET?: string;
  /** Základ OAuth API Seznamu, výchozí https://login.szn.cz. */
  SEZNAM_OAUTH_BASE?: string;
  /** Klíč pro podpis session cookie administrace (min. 32 znaků). Secret. */
  SESSION_SECRET?: string;
  /** Čárkou oddělené e-maily, které se smí vždy přihlásit (prvotní správci). */
  ADMIN_EMAILS?: string;
  /** Doména povolených účtů, výchozí bru-tech.cz. */
  ADMIN_DOMAIN?: string;
  /** Jen lokální vývoj: e-mail, za který se lze přihlásit bez Seznamu na localhostu. */
  DEV_AUTH_EMAIL?: string;
};

/** Minimální typy Cloudflare D1, které administrace používá. */
interface D1Meta {
  changes?: number;
  last_row_id?: number;
  [key: string]: unknown;
}
interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

/** Přihlášený uživatel administrace. */
interface AdminSession {
  email: string;
  name: string | null;
}

declare namespace App {
  interface Locals {
    admin?: AdminSession | null;
  }
}

declare module 'cloudflare:workers' {
  export const env: Env;
}

interface ImportMetaEnv {
  readonly PUBLIC_GA_MEASUREMENT_ID?: string;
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
