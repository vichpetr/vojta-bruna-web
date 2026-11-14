import { calculate, type CalcInput, type PricingConfig } from '../pricing.ts';
import { sanitizeAttribution } from '../attribution.ts';

export interface WebPayload {
  name: string; email: string; phone: string; message: string;
  quote?: { productName: string; company: string; items: { quantity: number; options: [string, string][] }[]; deliveryDate: string };
}
export type CrmInfo = { id: number; number: string; duplicate: boolean };

export async function saveWebInquiry(db: D1Database, config: PricingConfig, payload: WebPayload, raw: Record<string, unknown>, calc: CalcInput | null): Promise<CrmInfo> {
  const submissionId = typeof raw.submissionId === 'string' && /^[0-9a-f-]{36}$/i.test(raw.submissionId) ? raw.submissionId : null;
  const existing = () => db.prepare('SELECT id, number FROM inquiries WHERE submission_id = ?').bind(submissionId).first<{ id: number; number: string }>();
  if (submissionId) {
    const saved = await existing();
    if (saved) return { ...saved, duplicate: true };
  }
  const attribution = sanitizeAttribution(raw.attribution, raw.analyticsConsent);
  const src = attribution?.last.src ?? attribution?.first.src;
  const source = src ? await db.prepare('SELECT id FROM sources WHERE slug = ? AND active = 1').bind(src).first<{ id: number }>() : null;
  const quantity = payload.quote?.items.reduce((total, item) => total + item.quantity, 0) ?? 1;
  const summary = payload.quote ? [payload.quote.productName, ...payload.quote.items[0].options.map(([, value]) => value)].join(', ') : 'Dotaz z kontaktního formuláře';
  const detail = payload.quote?.items.map((item, i) => `Konfigurace ${i + 1}: ${item.options.map(([key, value]) => `${key}: ${value}`).join(', ')}; ${item.quantity} ks`).join('\n');
  const message = [payload.message, detail, payload.quote?.deliveryDate ? `Termín dodání: ${payload.quote.deliveryDate}` : ''].filter(Boolean).join('\n\n');
  const product = raw.product === 'arcan' ? 'arcan' : raw.product === 'betonova-zavazi' ? 'zavazi' : payload.quote ? 'jine' : 'sluzba';
  const value = calc ? Math.round(calculate(config, calc).cena * quantity) : null;
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 3; attempt++) {
    const last = await db.prepare('SELECT number FROM inquiries WHERE number LIKE ? ORDER BY length(number) DESC, number DESC LIMIT 1').bind(`POP-${year}-%`).first<{ number: string }>();
    const number = `POP-${year}-${String(Number(last?.number.split('-').at(-1) ?? 0) + 1).padStart(3, '0')}`;
    try {
      await db.batch([
        db.prepare(`INSERT INTO inquiries (number, product, config, quantity, summary, message, channel, source_id, attribution,
          contact_name, contact_email, contact_phone, contact_company, contact_ico, value_estimate, submission_id, privacy_notice_version, analytics_consent_at)
          VALUES (?, ?, ?, ?, ?, ?, 'web', ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-11-14', ?)`)
          .bind(number, product, calc ? JSON.stringify(calc) : null, quantity, summary, message, source?.id ?? null,
            attribution ? JSON.stringify(attribution) : null, payload.name, payload.email.toLowerCase(), payload.phone || null,
            payload.quote?.company || null, typeof raw.ico === 'string' && /^\d{8}$/.test(raw.ico) ? raw.ico : null,
            value, submissionId, attribution ? new Date().toISOString() : null),
        db.prepare(`INSERT INTO inquiry_events (inquiry_id, type, body) SELECT id, 'vytvoreno', 'Poptávka z webu' FROM inquiries WHERE number = ?`).bind(number),
      ]);
      const saved = await db.prepare('SELECT id, number FROM inquiries WHERE number = ?').bind(number).first<{ id: number; number: string }>();
      if (!saved) throw new Error('Inquiry insert missing');
      return { ...saved, duplicate: false };
    } catch (error) {
      if (submissionId) {
        const saved = await existing();
        if (saved) return { ...saved, duplicate: true };
      }
      if (!String(error).includes('UNIQUE') || attempt === 2) throw error;
    }
  }
  throw new Error('Inquiry number unavailable');
}
