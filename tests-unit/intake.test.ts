import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { defaultPricingConfig } from '../src/lib/pricing.ts';
import { parseConfigurator } from '../src/lib/configurator.ts';
import { sanitizeAttribution } from '../src/lib/attribution.ts';
import { saveWebInquiry } from '../src/lib/admin/intake.ts';
import { purgeExpiredInquiries } from '../src/lib/admin/retention.ts';

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const migration of ['0001_admin_crm.sql', '0002_reminder_deliveries.sql', '0003_web_intake_retention.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${migration}`, import.meta.url), 'utf8'));
  }
  const wrap = (sql: string, values: unknown[] = []): D1PreparedStatement => ({
    bind: (...args) => wrap(sql, args),
    async all() { return { results: sqlite.prepare(sql).all(...values as []), success: true, meta: {} } as never; },
    async first() { return (sqlite.prepare(sql).get(...values as []) ?? null) as never; },
    async run() { const r = sqlite.prepare(sql).run(...values as []); return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  const db: D1Database = { prepare: (sql) => wrap(sql), async batch(statements) {
    sqlite.exec('BEGIN');
    try { const results = []; for (const statement of statements) results.push(await statement.run()); sqlite.exec('COMMIT'); return results as never; }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  } };
  return { sqlite, db };
}
const config = defaultPricingConfig();
const arcan = { product: 'arcan', weight: 1500, colorId: config.colors[0].id, drawers: { d1: 1 }, equip: { e1: 1 } };
const payload = { name: 'Testovací zákazník', email: 'TEST@example.invalid', phone: '', message: 'Zadání', quote: { productName: 'ARCAN', company: 'Test', items: [{ quantity: 2, options: [['Hmotnost', '1000 kg']] as [string, string][] }], deliveryDate: '' } };

test('configurator rejects unsupported weights, products, colors and invalid equipment', () => {
  assert.ok(parseConfigurator(arcan, config));
  for (const bad of [{ ...arcan, weight: 1600 }, { ...arcan, colorId: 'unknown' }, { ...arcan, product: 'other' }, { ...arcan, equip: { e1: 1.5 } }, { ...arcan, drawers: { bad: 1 } }, { ...arcan, product: 'zavazi' }]) assert.equal(parseConfigurator(bad, config), null);
  assert.equal(parseConfigurator({ ...arcan, weight: 500, drawers: { d3: 20 } }, config), null);
});

test('attribution requires explicit consent and discards identifiers, URLs and arbitrary input', () => {
  const raw = { first: { src: 'katalog', email: 'someone@example.invalid', gclid: '123' }, last: { utm_campaign: 'zima-2026', landing: '/private?email=a' } };
  assert.equal(sanitizeAttribution(raw, false), null);
  assert.deepEqual(sanitizeAttribution(raw, true), { first: { src: 'katalog' }, last: { utm_campaign: 'zima-2026' } });
  assert.equal(sanitizeAttribution({ first: { src: 'a@example.invalid' }, last: { src: 'x' } }, true), null);
});

test('CRM stores configuration, quantities, privacy version and one event, retries are idempotent', async () => {
  const { sqlite, db } = fixture();
  try {
    const id = crypto.randomUUID();
    const calc = parseConfigurator(arcan, config)!;
    const first = await saveWebInquiry(db, config, payload, { product: 'arcan', submissionId: id, analyticsConsent: false, attribution: { first: { src: 'bad' }, last: { src: 'bad' } } }, calc);
    const again = await saveWebInquiry(db, config, payload, { product: 'arcan', submissionId: id }, calc);
    assert.equal(again.id, first.id); assert.equal(again.duplicate, true);
    const row = sqlite.prepare('SELECT * FROM inquiries').get()!;
    assert.equal(row.quantity, 2); assert.equal(row.contact_email, 'test@example.invalid');
    assert.equal(row.privacy_notice_version, '2026-11-14'); assert.equal(row.attribution, null);
    assert.deepEqual(JSON.parse(String(row.config)), calc);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM inquiry_events').get()!.n, 1);
  } finally { sqlite.close(); }
});

test('multi configuration legacy requests retain every variant, active source resolved only with consent', async () => {
  const { sqlite, db } = fixture();
  try {
    sqlite.exec("INSERT INTO sources (slug,name,channel) VALUES ('katalog','Katalog','jine')");
    await saveWebInquiry(db, config, { ...payload, quote: { ...payload.quote, items: [...payload.quote.items, { quantity: 3, options: [['Hmotnost', '1200 kg']] }] } }, { product: 'betonova-zavazi', analyticsConsent: true, attribution: { first: { src: 'katalog' }, last: { src: 'katalog' } } }, null);
    const row = sqlite.prepare('SELECT * FROM inquiries').get()!;
    assert.equal(row.quantity, 5); assert.match(String(row.message), /1200 kg/); assert.equal(row.source_id, 1); assert.ok(row.analytics_consent_at);
  } finally { sqlite.close(); }
});

test('12 month retention removes rejected inquiries and related records, preserves accepted work', async () => {
  const { sqlite, db } = fixture();
  try {
    for(const [number, status, closed] of [['expired','odmitnuto','2025-01-01'],['fresh','odmitnuto','2026-10-01'],['active','nova',null],['accepted','odmitnuto','2025-01-01']]) {
      sqlite.prepare('INSERT INTO inquiries (number,status,closed_at) VALUES (?,?,?)').run(number,status,closed);
    }
    sqlite.exec("INSERT INTO inquiry_events (inquiry_id,type,body) VALUES (1,'poznamka','test')");
    sqlite.exec("INSERT INTO quotes (number,inquiry_id,status,items,public_token) VALUES ('Q1',1,'odmitnuto','[]','t1'),('Q2',4,'prijato','[]','t2')");
    assert.equal(await purgeExpiredInquiries(db, Date.parse('2026-11-14T07:00:00Z')), 1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM inquiry_events').get()!.n, 0);
    assert.deepEqual(sqlite.prepare('SELECT number FROM inquiries ORDER BY id').all().map(r=>r.number), ['fresh','active','accepted']);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM quotes').get()!.n, 1);
    sqlite.exec("UPDATE inquiries SET status='kontaktovano' WHERE number='fresh'");
    assert.equal(sqlite.prepare("SELECT closed_at FROM inquiries WHERE number='fresh'").get()!.closed_at, null);
  } finally { sqlite.close(); }
});

 test('public ARCAN only accepts tested weight and drawer capacity including mixed sizes', () => {
  for (const drawers of [{ d1: 8 }, { d2: 4 }, { d3: 2 }, { d3: 1, d2: 1, d1: 2 }]) assert.ok(parseConfigurator({ ...arcan, drawers }, config));
  for (const drawers of [{ d1: 9 }, { d2: 5 }, { d3: 3 }, { d3: 1, d2: 2, d1: 1 }]) assert.equal(parseConfigurator({ ...arcan, drawers }, config), null);
  for (const weight of [500, 1000, 1400, 1600]) assert.equal(parseConfigurator({ ...arcan, weight }, config), null);
  assert.equal(parseConfigurator({ ...arcan, equip: { e1: 2 } }, config), null);
  for (let weight = 500; weight <= 2000; weight += 100) assert.ok(parseConfigurator({ ...arcan, product: 'zavazi', weight, drawers: {}, equip: {} }, config));
});
