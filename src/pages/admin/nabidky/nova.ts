import type { APIRoute } from 'astro';
import { requireDb } from '../../../lib/admin/db';
import { addEvent } from '../../../lib/admin/crm';
import { loadPricing } from '../../../lib/admin/settings';
import { createQuote, itemsFromCalc, type CalcPayload } from '../../../lib/admin/quotes';
import { todayPrague } from '../../../lib/admin/format';
import { WEIGHTS } from '../../../lib/pricing';

export const prerender = false;

/** Vytvoří koncept nabídky z kalkulace (POST z /admin/kalkulace). */
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const db = requireDb();
  const form = await request.formData();
  let calc: CalcPayload;
  try {
    calc = JSON.parse(String(form.get('calc') ?? ''));
  } catch {
    return redirect('/admin/kalkulace', 303);
  }
  if ((calc.product !== 'zavazi' && calc.product !== 'arcan') || !WEIGHTS.includes(Number(calc.weight))) {
    return redirect('/admin/kalkulace', 303);
  }
  const { config } = await loadPricing(db);
  const { result, items, qty, transport } = itemsFromCalc(config, calc);
  if (!result.ok) return redirect('/admin/kalkulace', 303);

  const inquiryId = Number(form.get('inquiry_id')) || null;
  const inquiry = inquiryId
    ? await db.prepare('SELECT id, customer_id FROM inquiries WHERE id = ?').bind(inquiryId).first<{ id: number; customer_id: number | null }>()
    : null;

  const { id, number } = await createQuote(db, {
    inquiry_id: inquiry?.id ?? null,
    customer_id: inquiry?.customer_id ?? null,
    title: calc.product === 'arcan' ? 'Cenová nabídka – ARCAN' : 'Cenová nabídka – betonová závaží',
    items,
    calc,
    transport_label: transport.price || calc.transport?.mode === 'odber' ? transport.label : null,
    transport_price: transport.price,
    vat_rate: config.fin.dph,
    cost_estimate: Math.round(result.naklady * qty),
    valid_until: todayPrague(30),
    delivery_term: null,
    created_by: locals.admin!.email,
  });
  if (inquiry) await addEvent(db, inquiry.id, 'nabidka', `Vytvořen koncept nabídky ${number}`, locals.admin!.email);
  return redirect(`/admin/nabidky/${id}?ok=${encodeURIComponent('Koncept nabídky vytvořen. Zkontrolujte texty a uložte.')}`, 303);
};
