import type { APIRoute } from 'astro';
import { checkAccess, finishOAuth, startSession } from '../../../lib/admin/auth';

export const prerender = false;

/** Návrat ze Seznamu: ověří účet a vytvoří session. */
export const GET: APIRoute = async ({ cookies, url, redirect }) => {
  const result = await finishOAuth(cookies, url);
  if (!result.ok) return redirect(`/admin/prihlaseni?chyba=${result.error}`, 302);
  const access = await checkAccess(result.email);
  if (!access.ok) {
    console.warn('Admin login odmítnut', result.email, access.reason);
    return redirect(`/admin/prihlaseni?chyba=${access.reason}`, 302);
  }
  const started = await startSession(cookies, url, result.email, access.name ?? result.name);
  return redirect(started ? result.next : '/admin/prihlaseni?chyba=nastaveni', 302);
};
