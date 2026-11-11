import type { APIRoute } from 'astro';
import { getDb } from '../../lib/admin/db';

export const prerender = false;

/**
 * Sledovací odkaz bru-tech.cz/go/<slug>: započítá kliknutí (jen počet za den,
 * bez osobních údajů a bez cookies) a přesměruje na cílovou stránku webu
 * s parametrem src a UTM. Neznámý nebo vypnutý odkaz vede na úvodní stránku.
 */
export const GET: APIRoute = async ({ params, url, redirect }) => {
  const db = getDb();
  const slug = String(params.slug ?? '').toLowerCase();
  if (!db || !/^[a-z0-9-]{1,64}$/.test(slug)) return redirect('/', 302);
  let source: { id: number; target_path: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null } | null = null;
  try {
    source = await db
      .prepare('SELECT id, target_path, utm_source, utm_medium, utm_campaign FROM sources WHERE slug = ? AND active = 1')
      .bind(slug)
      .first();
  } catch (err) {
    console.error('go/', err);
  }
  if (!source) return redirect('/', 302);

  const target = new URL(source.target_path.startsWith('/') ? source.target_path : '/', url.origin);
  target.searchParams.set('src', slug);
  if (source.utm_source) target.searchParams.set('utm_source', source.utm_source);
  if (source.utm_medium) target.searchParams.set('utm_medium', source.utm_medium);
  if (source.utm_campaign) target.searchParams.set('utm_campaign', source.utm_campaign);
  // Kliknutí z reklam nesou vlastní identifikátory; předáme je dál.
  for (const key of ['gclid', 'fbclid', 'msclkid']) {
    const v = url.searchParams.get(key);
    if (v) target.searchParams.set(key, v);
  }

  const day = new Date().toISOString().slice(0, 10);
  try {
    await db
      .prepare(`INSERT INTO source_clicks (source_id, day, clicks) VALUES (?, ?, 1)
                ON CONFLICT(source_id, day) DO UPDATE SET clicks = clicks + 1`)
      .bind(source.id, day)
      .run();
  } catch (err) {
    console.error('go/ click', err);
  }
  return new Response(null, {
    status: 302,
    headers: { Location: target.pathname + target.search, 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
  });
};
