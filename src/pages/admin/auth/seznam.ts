import type { APIRoute } from 'astro';
import { buildAuthorizeUrl, safeNext } from '../../../lib/admin/auth';

export const prerender = false;

/** Zahájí přihlášení přes Seznam (OAuth 2.0 s PKCE). */
export const GET: APIRoute = async ({ cookies, url, redirect }) => {
  const target = await buildAuthorizeUrl(cookies, url, safeNext(url.searchParams.get('next')));
  return target ? redirect(target, 302) : redirect('/admin/prihlaseni?chyba=nastaveni', 302);
};
