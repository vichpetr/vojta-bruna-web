import type { APIRoute } from 'astro';
import { checkAccess, devLoginEmail, safeNext, startSession } from '../../../lib/admin/auth';

export const prerender = false;

/** Jen lokální vývoj (localhost + DEV_AUTH_EMAIL v .dev.vars). V produkci vrací 404. */
export const POST: APIRoute = async ({ cookies, url, request, redirect }) => {
  const email = devLoginEmail(url);
  if (!email) return new Response('Nenalezeno', { status: 404 });
  const form = await request.formData();
  const access = await checkAccess(email);
  if (!access.ok) return redirect(`/admin/prihlaseni?chyba=${access.reason}`, 302);
  await startSession(cookies, url, email, access.name ?? 'Vývojář');
  return redirect(safeNext(String(form.get('next') ?? '')), 302);
};
