import { calculate, describeConfiguration, transportCost, type CalcInput, type PricingConfig, type TransportInput } from '../pricing';
import { nextNumber, randomToken } from './db';

export interface QuoteItem {
  name: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface QuoteTotals {
  itemsNet: number;
  discount: number;
  transport: number;
  net: number;
  vat: number;
  gross: number;
}

export function quoteTotals(items: QuoteItem[], discountPct: number, transport: number, vatRate: number): QuoteTotals {
  const itemsNet = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const discount = (itemsNet * Math.max(0, Math.min(100, discountPct))) / 100;
  const net = itemsNet - discount + transport;
  const vat = (net * vatRate) / 100;
  return { itemsNet, discount, transport, net, vat, gross: net + vat };
}

export type CalcPayload = CalcInput & { qty?: number; transport?: TransportInput };

/** Převede výsledek kalkulace na položky nabídky se zamrazenými cenami. */
export function itemsFromCalc(config: PricingConfig, calc: CalcPayload) {
  const result = calculate(config, calc);
  const qty = Math.max(1, Math.round(calc.qty ?? 1));
  const description = describeConfiguration(config, calc);
  const name = calc.product === 'arcan' ? 'ARCAN – multifunkční závaží s mobilní dílnou' : 'Betonové závaží do tříbodového závěsu';
  const items: QuoteItem[] = [{ name, description: `${description}. Prohlášení o shodě CE.`, qty, unit: 'ks', unitPrice: Math.round(result.cena) }];
  const tr = transportCost(config, calc.transport ?? { mode: 'odber' });
  return { result, items, qty, transport: { label: tr.label, price: Math.round(tr.cost) } };
}

export async function createQuote(
  db: D1Database,
  d: {
    inquiry_id: number | null;
    customer_id: number | null;
    title: string;
    items: QuoteItem[];
    calc: unknown;
    transport_label: string | null;
    transport_price: number;
    vat_rate: number;
    cost_estimate: number | null;
    valid_until: string;
    delivery_term: string | null;
    created_by: string;
  },
): Promise<{ id: number; number: string }> {
  const t = quoteTotals(d.items, 0, d.transport_price, d.vat_rate);
  for (let attempt = 0; attempt < 3; attempt++) {
    const number = await nextNumber(db, 'quotes', 'NAB');
    try {
      const res = await db
        .prepare(
          `INSERT INTO quotes (number, inquiry_id, customer_id, title, items, calc, transport_label, transport_price, vat_rate,
             total_net, total_vat, total_gross, cost_estimate, valid_until, delivery_term, public_token, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          number, d.inquiry_id, d.customer_id, d.title, JSON.stringify(d.items), d.calc ? JSON.stringify(d.calc) : null,
          d.transport_label, d.transport_price, d.vat_rate, t.net, t.vat, t.gross, d.cost_estimate, d.valid_until,
          d.delivery_term, randomToken(), d.created_by,
        )
        .run();
      return { id: Number(res.meta.last_row_id), number };
    } catch (err) {
      if (!String(err).includes('UNIQUE') || attempt === 2) throw err;
    }
  }
  throw new Error('Nepodařilo se přidělit číslo nabídky.');
}
