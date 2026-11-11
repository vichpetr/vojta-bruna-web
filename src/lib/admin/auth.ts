import type { AstroCookies } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from './db';

/**
 * Přihlášení do administrace přes Seznam (OAuth 2.0 + PKCE) a podepsaná session.
 *
 * Session je cookie `bt_admin` = base64url(JSON) + "." + HMAC-SHA256 (SESSION_SECRET).
 * Každý požadavek navíc ověří, že účet je v databázi stále aktivní.
 */

export const SESSION_COOKIE = 'bt_admin';
const OAUTH_COOKIE = 'bt_oauth';
const SESSION_DAYS = 7;
const OAUTH_MINUTES = 10;

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function secret(): string | null {
  const s = env.SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

async function hmac(data: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sign(payload: object): Promise<string | null> {
  const key = secret();
  if (!key) return null;
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(body, key)}`;
}

async function verify<T extends { exp: number }>(token: string | undefined): Promise<T | null> {
  const key = secret();
  if (!key || !token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  if (!safeEqual(sig, await hmac(body, key))) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(body))) as T;
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Je přihlašování nastavené? (chybějící secrets ukáže přihlašovací stránka). */
export function authConfigStatus(): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!env.SEZNAM_CLIENT_ID) missing.push('SEZNAM_CLIENT_ID');
  if (!env.SEZNAM_CLIENT_SECRET) missing.push('SEZNAM_CLIENT_SECRET');
  if (!secret()) missing.push('SESSION_SECRET (alespoň 32 znaků)');
  if (!env.DB) missing.push('D1 binding DB');
  return { ready: missing.length === 0, missing };
}

export function adminDomain(): string {
  return (env.ADMIN_DOMAIN || 'bru-tech.cz').toLowerCase();
}

function bootstrapEmails(): string[] {
  return (env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export type AccessDecision = { ok: true; name: string | null } | { ok: false; reason: 'domena' | 'neni-povolen' | 'deaktivovan' | 'databaze' };

/**
 * Smí se e-mail přihlásit? Musí být na doméně bru-tech.cz a buď aktivní
 * v tabulce admin_users, nebo uvedený v ADMIN_EMAILS (ten se při prvním
 * přihlášení do tabulky zapíše).
 */
export async function checkAccess(emailRaw: string): Promise<AccessDecision> {
  const email = emailRaw.trim().toLowerCase();
  if (!email.endsWith(`@${adminDomain()}`)) return { ok: false, reason: 'domena' };
  const db = getDb();
  if (!db) return { ok: false, reason: 'databaze' };
  const row = await db
    .prepare('SELECT name, active FROM admin_users WHERE email = ?')
    .bind(email)
    .first<{ name: string | null; active: number }>();
  if (row) return row.active ? { ok: true, name: row.name } : { ok: false, reason: 'deaktivovan' };
  if (bootstrapEmails().includes(email)) {
    await db.prepare(`INSERT OR IGNORE INTO admin_users (email, created_by) VALUES (?, 'ADMIN_EMAILS')`).bind(email).run();
    return { ok: true, name: null };
  }
  return { ok: false, reason: 'neni-povolen' };
}

const cookieBase = (url: URL) => ({
  httpOnly: true,
  secure: url.protocol === 'https:',
  sameSite: 'lax' as const,
  path: '/',
});

export async function startSession(cookies: AstroCookies, url: URL, email: string, name: string | null): Promise<boolean> {
  const token = await sign({ e: email.toLowerCase(), n: name, exp: Date.now() + SESSION_DAYS * 86400000 });
  if (!token) return false;
  cookies.set(SESSION_COOKIE, token, { ...cookieBase(url), maxAge: SESSION_DAYS * 86400 });
  const db = getDb();
  if (db) {
    await db
      .prepare(`UPDATE admin_users SET last_login_at = datetime('now'), name = COALESCE(?, name) WHERE email = ?`)
      .bind(name, email.toLowerCase())
      .run();
  }
  return true;
}

export function endSession(cookies: AstroCookies, url: URL): void {
  cookies.delete(SESSION_COOKIE, { path: '/', secure: url.protocol === 'https:' });
}

/** Ověří session z cookie a že je účet stále aktivní. */
export async function readSession(cookies: AstroCookies): Promise<AdminSession | null> {
  const data = await verify<{ e: string; n: string | null; exp: number }>(cookies.get(SESSION_COOKIE)?.value);
  if (!data) return null;
  const db = getDb();
  if (!db) return null;
  const row = await db.prepare('SELECT name, active FROM admin_users WHERE email = ?').bind(data.e).first<{ name: string | null; active: number }>();
  if (!row?.active) return null;
  return { email: data.e, name: row.name ?? data.n };
}

/* ---------- OAuth Seznam ---------- */

function oauthBase(): string {
  return (env.SEZNAM_OAUTH_BASE || 'https://login.szn.cz').replace(/\/+$/, '');
}

export function callbackUrl(url: URL): string {
  return new URL('/admin/auth/callback', url.origin).href;
}

/** Bezpečná návratová adresa: jen cesta uvnitř /admin. */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/admin(\/|$)/.test(next) && !next.startsWith('//') ? next : '/admin';
}

export async function buildAuthorizeUrl(cookies: AstroCookies, url: URL, next: string): Promise<string | null> {
  const clientId = env.SEZNAM_CLIENT_ID;
  if (!clientId) return null;
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
  const token = await sign({ s: state, v: verifier, n: safeNext(next), exp: Date.now() + OAUTH_MINUTES * 60000 });
  if (!token) return null;
  cookies.set(OAUTH_COOKIE, token, { ...cookieBase(url), maxAge: OAUTH_MINUTES * 60, path: '/admin/auth' });
  const params = new URLSearchParams({
    client_id: clientId,
    scope: 'identity',
    response_type: 'code',
    redirect_uri: callbackUrl(url),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return `${oauthBase()}/api/v1/oauth/auth?${params}`;
}

export type CallbackResult =
  | { ok: true; email: string; name: string | null; next: string }
  | { ok: false; error: 'stav' | 'token' | 'uzivatel' | 'email' | 'zruseno' };

/** Dokončí přihlášení: ověří state, vymění kód za token a načte e-mail uživatele. */
export async function finishOAuth(cookies: AstroCookies, url: URL): Promise<CallbackResult> {
  const saved = await verify<{ s: string; v: string; n: string; exp: number }>(cookies.get(OAUTH_COOKIE)?.value);
  cookies.delete(OAUTH_COOKIE, { path: '/admin/auth', secure: url.protocol === 'https:' });
  if (url.searchParams.get('error')) return { ok: false, error: 'zruseno' };
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!saved || !code || !state || !safeEqual(state, saved.s)) return { ok: false, error: 'stav' };

  const tokenRes = await fetch(`${oauthBase()}/api/v1/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl(url),
      client_id: env.SEZNAM_CLIENT_ID,
      client_secret: env.SEZNAM_CLIENT_SECRET,
      code_verifier: saved.v,
    }),
  });
  if (!tokenRes.ok) {
    console.error('Seznam OAuth token', tokenRes.status, await tokenRes.text().catch(() => ''));
    return { ok: false, error: 'token' };
  }
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) return { ok: false, error: 'token' };

  const userRes = await fetch(`${oauthBase()}/api/v1/user`, {
    headers: { Authorization: `bearer ${token.access_token}`, Accept: 'application/json' },
  });
  if (!userRes.ok) {
    console.error('Seznam OAuth user', userRes.status);
    return { ok: false, error: 'uzivatel' };
  }
  const user = (await userRes.json()) as { email?: string | null; firstname?: string; lastname?: string };
  if (!user.email) return { ok: false, error: 'email' };
  const name = [user.firstname, user.lastname].filter(Boolean).join(' ') || null;
  return { ok: true, email: user.email.toLowerCase(), name, next: saved.n };
}

/** Lokální vývoj: přihlášení bez Seznamu, jen na localhostu a s nastaveným DEV_AUTH_EMAIL. */
export function devLoginEmail(url: URL): string | null {
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return local && env.DEV_AUTH_EMAIL ? env.DEV_AUTH_EMAIL.toLowerCase() : null;
}

export const ACCESS_MESSAGES: Record<string, string> = {
  domena: 'Do administrace se lze přihlásit jen účtem na doméně bru-tech.cz.',
  'neni-povolen': 'Tento účet nemá do administrace přístup. Požádejte správce, aby vás přidal mezi uživatele.',
  deaktivovan: 'Tento účet byl v administraci deaktivován.',
  databaze: 'Databáze administrace není dostupná. Zkuste to prosím později.',
  stav: 'Přihlášení vypršelo nebo bylo přerušeno. Zkuste to prosím znovu.',
  token: 'Seznam přihlášení nepotvrdil. Zkuste to prosím znovu.',
  uzivatel: 'Nepodařilo se načíst údaje účtu ze Seznamu.',
  email: 'Účet na Seznamu nemá e-mailovou adresu.',
  zruseno: 'Přihlášení bylo zrušeno.',
  nastaveni: 'Přihlašování ještě není nastavené.',
};
