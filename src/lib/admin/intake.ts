/**
 * Příjem poptávek z webu do CRM (volá api/contact). Selhání tady nesmí
 * zablokovat odeslání e-mailu – volající chybu jen zaloguje.
 */
import products from '../../data/products.json';
import { allowedWeights, calculate, describeConfiguration, type CalcInput, type PricingConfig } from '../pricing';
import { normalizeIco } from './contacts';
import { createInquiry } from './crm';

/** Produkt na webu (products.json id) → druh v kalkulaci. */
export const PRODUCT_KIND: Record<string, 'zavazi' | 'arcan'> = { 'betonova-zavazi': 'zavazi', arcan: 'arcan' };
export const KIND_PRODUCT: Record<'zavazi' | 'arcan', string> = { zavazi: 'betonova-zavazi', arcan: 'arcan' };

/** Barvy formuláře na webu ↔ barvy v sazbách (podle začátku názvu). */
const COLOR_RULES: [siteValue: string, pattern: RegExp][] = [
  ['cerna', /^čern/i],
  ['seda', /^šed/i],
  ['zelena-jd', /^zelen/i],
];

export function siteColorFor(colorName: string): string {
  return COLOR_RULES.find(([, re]) => re.test(colorName.trim()))?.[0] ?? 'jina';
}

export function pricingColorFor(config: PricingConfig, siteValue: string): string | null {
  const rule = COLOR_RULES.find(([v]) => v === siteValue);
  if (!rule) return null;
  return config.colors.find((c) => rule[1].test(c.name.trim()))?.id ?? null;
}

const ATTR_KEYS = ['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid', 'landing', 'referrer', 'at'] as const;
export type Touch = Partial<Record<(typeof ATTR_KEYS)[number], string>>;

function cleanTouch(raw: unknown): Touch | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const out: Touch = {};
  for (const key of ATTR_KEYS) {
    const v = (raw as Record<string, unknown>)[key];
    // eslint-disable-next-line no-control-regex
    if (typeof v === 'string' && v.trim()) out[key] = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 300);
  }
  return Object.keys(out).length ? out : null;
}

/** Zdroj návštěvy poslaný z prohlížeče (první a poslední vstup v relaci). */
export function sanitizeAttribution(raw: unknown): { first?: Touch; last?: Touch } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const first = cleanTouch((raw as Record<string, unknown>).first);
  const last = cleanTouch((raw as Record<string, unknown>).last);
  if (!first && !last) return null;
  return { ...(first ? { first } : {}), ...(last ? { last } : {}) };
}

/** Konfigurace z konfigurátoru ověřená proti aktuálním sazbám. */
export function parseConfigurator(raw: unknown, config: PricingConfig): CalcInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const product = r.product === 'arcan' ? 'arcan' : r.product === 'zavazi' ? 'zavazi' : null;
  if (!product) return null;
  const weight = Number(r.weight);
  if (!allowedWeights(config, product).includes(weight)) return null;
  const colorId = config.colors.some((c) => c.id === r.colorId) ? String(r.colorId) : (config.colors[0]?.id ?? '');
  const counts = (src: unknown, ids: string[]) => {
    const out: Record<string, number> = {};
    if (typeof src !== 'object' || src === null) return out;
    for (const id of ids) {
      const n = Math.round(Number((src as Record<string, unknown>)[id]));
      if (Number.isFinite(n) && n > 0) out[id] = Math.min(n, 20);
    }
    return out;
  };
  return {
    product,
    weight,
    colorId,
    drawers: product === 'arcan' ? counts(r.drawers, config.arcan.drawers.map((d) => d.id)) : {},
    equip: product === 'arcan' ? counts(r.equip, config.arcan.equip.map((e) => e.id)) : {},
  };
}

/** Text výbavy ARCANu do e-mailu, např. „4× zásuvka Střední, Svěrák na výsuvu“. */
export function equipmentText(config: PricingConfig, calc: CalcInput): string {
  const full = describeConfiguration(config, calc);
  return full.split(', ').slice(2).join(', ');
}

interface WebPayload {
  name: string;
  email: string;
  phone: string;
  message: string;
  quote?: { productName: string; company: string; items: { quantity: number; options: [string, string][] }[]; deliveryDate: string };
}

/** Uloží poptávku z webu do CRM. Vrací číslo poptávky a název zdroje. */
export async function saveWebInquiry(
  db: D1Database,
  config: PricingConfig,
  payload: WebPayload,
  raw: Record<string, unknown>,
  calcFromConfigurator: CalcInput | null,
): Promise<{ id: number; number: string; sourceName: string | null }> {
  const attribution = sanitizeAttribution(raw.attribution);
  const srcSlug = (attribution?.last?.src ?? attribution?.first?.src ?? '').toLowerCase();
  const source = /^[a-z0-9-]{1,64}$/.test(srcSlug)
    ? await db.prepare('SELECT id, name FROM sources WHERE slug = ?').bind(srcSlug).first<{ id: number; name: string }>()
    : null;

  const productId = typeof raw.product === 'string' ? raw.product : '';
  const kind = PRODUCT_KIND[productId] ?? null;
  const quantity = payload.quote ? payload.quote.items.reduce((s, i) => s + i.quantity, 0) : 1;

  let calc: CalcInput | null = calcFromConfigurator;
  if (!calc && kind && Array.isArray(raw.items) && raw.items.length) {
    const first = raw.items[0] as { options?: Record<string, unknown> };
    const weight = Number(first?.options?.weightKg);
    const colorId = pricingColorFor(config, String(first?.options?.color ?? ''));
    if (allowedWeights(config, kind).includes(weight)) calc = { product: kind, weight, colorId: colorId ?? config.colors[0]?.id ?? '' };
  }
  let valueEstimate: number | null = null;
  if (calc) {
    const r = calculate(config, calc);
    if (r.ok) valueEstimate = Math.round(r.cena * quantity);
  }

  const itemsText = payload.quote && payload.quote.items.length > 1
    ? payload.quote.items.map((i, n) => `Konfigurace ${n + 1}: ${[...i.options.map(([, v]) => v), `${i.quantity} ks`].join(', ')}`).join('\n')
    : '';
  const summary = calc
    ? describeConfiguration(config, calc)
    : payload.quote
      ? [payload.quote.productName, ...(payload.quote.items[0]?.options.map(([, v]) => v) ?? [])].join(', ')
      : 'Dotaz z kontaktního formuláře';
  const message = [payload.message, itemsText, payload.quote?.deliveryDate ? `Požadovaný termín dodání: ${payload.quote.deliveryDate}` : '']
    .filter(Boolean)
    .join('\n\n') || null;

  const { id, number } = await createInquiry(db, {
    customer_id: null,
    product: kind ?? (payload.quote ? 'jine' : 'sluzba'),
    config: calc ? { ...calc, qty: quantity } : null,
    quantity,
    summary,
    message,
    channel: 'web',
    source_id: source?.id ?? null,
    attribution,
    contact_name: payload.name || null,
    contact_email: payload.email ? payload.email.toLowerCase() : null,
    contact_phone: payload.phone || null,
    contact_company: payload.quote?.company || (typeof raw.company === 'string' ? raw.company.slice(0, 150) : '') || null,
    contact_ico: normalizeIco(raw.ico),
    value_estimate: valueEstimate,
    created_by: null,
  });
  return { id, number, sourceName: source?.name ?? null };
}

export const productNames: Record<string, string> = Object.fromEntries(products.map((p) => [p.id, p.name]));
