import type { APIRoute } from 'astro';
import { requireDb } from '../../../lib/admin/db';
import { savePricing } from '../../../lib/admin/settings';

export const prerender = false;

/** Uloží sazby a konfiguraci produktů (JSON PricingConfig). */
export const POST: APIRoute = async ({ request, locals }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Neplatný JSON.' }, { status: 400 });
  }
  const config = await savePricing(requireDb(), body, locals.admin!.email);
  return Response.json({ ok: true, config });
};
