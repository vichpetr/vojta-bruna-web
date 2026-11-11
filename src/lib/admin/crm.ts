import { normalizeEmail, normalizeIco, normalizePhone } from './contacts';
import { nextNumber } from './db';

export interface Customer {
  id: number;
  kind: 'firma' | 'osoba';
  name: string;
  contact_person: string | null;
  ico: string | null;
  dic: string | null;
  email: string | null;
  phone: string | null;
  street: string | null;
  city: string | null;
  zip: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerInput {
  kind?: string;
  name?: string;
  contact_person?: string;
  ico?: string;
  dic?: string;
  email?: string;
  phone?: string;
  street?: string;
  city?: string;
  zip?: string;
  note?: string;
}

const clean = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s ? s : null;
};

export function customerFromForm(form: FormData): CustomerInput {
  const get = (k: string) => String(form.get(k) ?? '');
  return {
    kind: get('kind'),
    name: get('name'),
    contact_person: get('contact_person'),
    ico: get('ico'),
    dic: get('dic'),
    email: get('email'),
    phone: get('phone'),
    street: get('street'),
    city: get('city'),
    zip: get('zip'),
    note: get('note'),
  };
}

/** Vyčistí a znormalizuje údaje zákazníka. Vrací chybu, když chybí jméno. */
export function normalizeCustomer(input: CustomerInput): { ok: true; data: Omit<Customer, 'id' | 'created_at' | 'updated_at'> } | { ok: false; error: string } {
  const name = clean(input.name);
  if (!name) return { ok: false, error: 'Vyplňte název firmy nebo jméno.' };
  const icoRaw = clean(input.ico);
  const ico = icoRaw ? normalizeIco(icoRaw) : null;
  if (icoRaw && !ico) return { ok: false, error: 'IČO nemá platný tvar (8 číslic s kontrolní číslicí).' };
  const emailRaw = clean(input.email);
  const email = emailRaw ? normalizeEmail(emailRaw) : null;
  if (emailRaw && !email) return { ok: false, error: 'E-mail nemá platný tvar.' };
  const phoneRaw = clean(input.phone);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { ok: false, error: 'Telefon nemá platný tvar.' };
  return {
    ok: true,
    data: {
      kind: input.kind === 'osoba' ? 'osoba' : 'firma',
      name,
      contact_person: clean(input.contact_person),
      ico,
      dic: clean(input.dic)?.toUpperCase().replace(/\s/g, '') ?? null,
      email,
      phone,
      street: clean(input.street),
      city: clean(input.city),
      zip: clean(input.zip),
      note: clean(input.note),
    },
  };
}

/** Možné shody podle IČO, e-mailu nebo telefonu (nespojuje automaticky). */
export async function findMatches(
  db: D1Database,
  q: { ico?: string | null; email?: string | null; phone?: string | null },
  excludeId?: number,
): Promise<(Customer & { reason: string })[]> {
  const conds: string[] = [];
  const binds: unknown[] = [];
  if (q.ico) { conds.push('ico = ?'); binds.push(q.ico); }
  if (q.email) { conds.push('email = ?'); binds.push(q.email); }
  if (q.phone) { conds.push('phone = ?'); binds.push(q.phone); }
  if (!conds.length) return [];
  const { results } = await db
    .prepare(`SELECT * FROM customers WHERE (${conds.join(' OR ')}) ${excludeId ? 'AND id != ?' : ''} LIMIT 10`)
    .bind(...binds, ...(excludeId ? [excludeId] : []))
    .all<Customer>();
  return results.map((c) => ({
    ...c,
    reason: [q.ico && c.ico === q.ico && 'IČO', q.email && c.email === q.email && 'e-mail', q.phone && c.phone === q.phone && 'telefon'].filter(Boolean).join(', '),
  }));
}

export async function insertCustomer(db: D1Database, d: Omit<Customer, 'id' | 'created_at' | 'updated_at'>): Promise<number> {
  const res = await db
    .prepare(
      `INSERT INTO customers (kind, name, contact_person, ico, dic, email, phone, street, city, zip, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(d.kind, d.name, d.contact_person, d.ico, d.dic, d.email, d.phone, d.street, d.city, d.zip, d.note)
    .run();
  return Number(res.meta.last_row_id);
}

export async function updateCustomer(db: D1Database, id: number, d: Omit<Customer, 'id' | 'created_at' | 'updated_at'>): Promise<void> {
  await db
    .prepare(
      `UPDATE customers SET kind = ?, name = ?, contact_person = ?, ico = ?, dic = ?, email = ?, phone = ?, street = ?, city = ?, zip = ?, note = ?,
       updated_at = datetime('now') WHERE id = ?`,
    )
    .bind(d.kind, d.name, d.contact_person, d.ico, d.dic, d.email, d.phone, d.street, d.city, d.zip, d.note, id)
    .run();
}

export async function addEvent(db: D1Database, inquiryId: number, type: string, body: string | null, by: string | null): Promise<void> {
  await db.prepare('INSERT INTO inquiry_events (inquiry_id, type, body, created_by) VALUES (?, ?, ?, ?)').bind(inquiryId, type, body, by).run();
}

export interface NewInquiry {
  customer_id: number | null;
  product: string | null;
  config: unknown;
  quantity: number;
  summary: string | null;
  message: string | null;
  channel: string;
  source_id: number | null;
  attribution: unknown;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_company: string | null;
  contact_ico: string | null;
  value_estimate: number | null;
  created_by: string | null;
}

/** Založí poptávku s číslem POP-RRRR-NNN a první událostí na časové ose. */
export async function createInquiry(db: D1Database, d: NewInquiry): Promise<{ id: number; number: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const number = await nextNumber(db, 'inquiries', 'POP');
    try {
      const res = await db
        .prepare(
          `INSERT INTO inquiries (number, customer_id, product, config, quantity, summary, message, channel, source_id, attribution,
             contact_name, contact_email, contact_phone, contact_company, contact_ico, value_estimate, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          number, d.customer_id, d.product, d.config ? JSON.stringify(d.config) : null, d.quantity, d.summary, d.message, d.channel,
          d.source_id, d.attribution ? JSON.stringify(d.attribution) : null, d.contact_name, d.contact_email, d.contact_phone,
          d.contact_company, d.contact_ico, d.value_estimate, d.created_by,
        )
        .run();
      const id = Number(res.meta.last_row_id);
      await addEvent(db, id, 'vytvoreno', d.channel === 'web' ? 'Poptávka z webu' : `Zadáno ručně (${d.channel})`, d.created_by);
      return { id, number };
    } catch (err) {
      if (!String(err).includes('UNIQUE') || attempt === 2) throw err;
    }
  }
  throw new Error('Nepodařilo se přidělit číslo poptávky.');
}

export function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
