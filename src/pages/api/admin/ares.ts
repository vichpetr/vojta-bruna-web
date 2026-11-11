import type { APIRoute } from 'astro';
import { fetchAres } from '../../../lib/admin/ares';
import { normalizeIco } from '../../../lib/admin/contacts';

export const prerender = false;

/** Údaje firmy z ARES podle IČO pro předvyplnění zákazníka. */
export const GET: APIRoute = async ({ url }) => {
  const ico = normalizeIco(url.searchParams.get('ico'));
  if (!ico) return Response.json({ error: 'IČO nemá platný tvar.' }, { status: 400 });
  try {
    const company = await fetchAres(ico);
    return company ? Response.json(company) : Response.json({ error: 'Firma s tímto IČO v ARES není.' }, { status: 404 });
  } catch (err) {
    console.error('ARES', err);
    return Response.json({ error: 'ARES teď neodpovídá, zkuste to později.' }, { status: 502 });
  }
};
