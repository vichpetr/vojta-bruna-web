import type { MiddlewareHandler } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { readSession } from './lib/admin/auth';
import { withSecurityHeaders } from './lib/security-headers';

/** Stránky administrace, které jsou dostupné bez přihlášení. */
const PUBLIC_ADMIN = new Set(['/admin/prihlaseni', '/admin/auth/seznam', '/admin/auth/callback', '/admin/auth/dev']);

function isAdminPath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
}

function withAdminHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('X-Frame-Options', 'DENY');
  out.headers.set('Referrer-Policy', 'same-origin');
  return out;
}

/**
 * Chrání /admin a /api/admin: bez platné session přesměruje na přihlášení,
 * u změnových požadavků kontroluje původ (ochrana proti CSRF). Odpovědím
 * vykresleným Workerem doplňuje bezpečnostní hlavičky (statické soubory je mají
 * z public/_headers); předgenerované stránky middleware nijak nemění.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  return withSecurityHeaders((await handleDynamic(context, next)) as Response);
});

const handleDynamic: MiddlewareHandler = async (context, next) => {
  const path = context.url.pathname.replace(/\/+$/, '') || '/';
  if (!isAdminPath(path)) return next();

  if (!['GET', 'HEAD', 'OPTIONS'].includes(context.request.method)) {
    const origin = context.request.headers.get('origin');
    if (!origin || origin !== context.url.origin) {
      return withAdminHeaders(new Response('Požadavek odmítnut: neplatný původ.', { status: 403 }));
    }
  }

  let session: AdminSession | null = null;
  try {
    session = await readSession(context.cookies);
  } catch (err) {
    console.error('Admin session', err);
  }
  context.locals.admin = session;

  if (!session && !PUBLIC_ADMIN.has(path)) {
    if (path.startsWith('/api/admin/')) {
      return withAdminHeaders(Response.json({ error: 'Nepřihlášen' }, { status: 401 }));
    }
    const target = context.url.pathname + context.url.search;
    return withAdminHeaders(context.redirect(`/admin/prihlaseni?next=${encodeURIComponent(target)}`, 302));
  }

  return withAdminHeaders(await next());
};
