import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { reminderDay, sendDailyReminders } from '../src/lib/admin/reminders.ts';

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of ['0001_admin_crm.sql', '0002_reminder_deliveries.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  }
  const wrap = (sql: string, values: unknown[] = []): D1PreparedStatement => ({
    bind: (...args) => wrap(sql, args),
    async all() { return { results: sqlite.prepare(sql).all(...values as []), success: true, meta: {} } as never; },
    async first() { return (sqlite.prepare(sql).get(...values as []) ?? null) as never; },
    async run() { const r = sqlite.prepare(sql).run(...values as []); return { results: [], success: true, meta: { changes: Number(r.changes) } }; },
  });
  const db: D1Database = { prepare: (sql) => wrap(sql), batch: async () => [] };
  const env = { DB: db, REMINDER_EMAILS_ENABLED: 'true', REMINDER_EMAIL_TO: 'one@example.com, two@example.com' };
  const add = (number: string, status: string, due: string | null) => sqlite.prepare(
    'INSERT INTO inquiries (number, status, next_action_at, next_action_note, contact_name) VALUES (?, ?, ?, ?, ?)'
  ).run(number, status, due, '<script>alert(1)</script>', 'A & B');
  return { sqlite, env, add };
}

const timestamp = Date.parse('2026-11-14T07:00:00Z');

test('Prague calendar day handles summer and winter midnight', () => {
  assert.equal(reminderDay(Date.parse('2026-07-01T22:30:00Z')), '2026-07-02');
  assert.equal(reminderDay(Date.parse('2026-11-14T23:30:00Z')), '2026-11-15');
});

test('only due open reminders, escaped HTML, separate recipients, duplicate suppression', async () => {
  const { sqlite, env, add } = fixture();
  try {
    add('OVERDUE', 'nova', '2026-11-13');
    add('TODAY', 'kontaktovano', '2026-11-14');
    add('FUTURE', 'nabidka', '2026-11-15');
    add('CLOSED', 'predano', '2026-11-10');
    add('UNSCHEDULED', 'nova', null);
    const mails: { to: string; text: string; html: string }[] = [];
    const send = async (mail: typeof mails[number]) => { mails.push(mail); };
    assert.equal(await sendDailyReminders(env, timestamp, send), 2);
    assert.deepEqual(mails.map((m) => m.to), ['one@example.com', 'two@example.com']);
    assert.match(mails[0].text, /OVERDUE/);
    assert.match(mails[0].text, /TODAY/);
    assert.doesNotMatch(mails[0].text, /FUTURE|CLOSED|UNSCHEDULED/);
    assert.doesNotMatch(mails[0].html, /<script>/);
    assert.match(mails[0].html, /&lt;script&gt;/);
    assert.equal(await sendDailyReminders(env, timestamp, send), 0);
  } finally { sqlite.close(); }
});

test('failed recipient can retry without resending to successful recipient', async () => {
  const { sqlite, env, add } = fixture();
  try {
    add('DUE', 'nabidka', '2026-11-14');
    const recipients: string[] = [];
    await assert.rejects(sendDailyReminders(env, timestamp, async (mail) => {
      if (mail.to === 'one@example.com') throw new Error('SMTP unavailable');
      recipients.push(mail.to);
    }));
    assert.equal(await sendDailyReminders(env, timestamp, async (mail) => { recipients.push(mail.to); }), 1);
    assert.deepEqual(recipients, ['two@example.com', 'one@example.com']);
  } finally { sqlite.close(); }
});

test('disabled preview and empty digest never send', async () => {
  const { sqlite, env } = fixture();
  try {
    const send = async () => { assert.fail('must not send'); };
    assert.equal(await sendDailyReminders({ REMINDER_EMAILS_ENABLED: 'false' }, timestamp, send), 0);
    assert.equal(await sendDailyReminders(env, timestamp, send), 0);
  } finally { sqlite.close(); }
});

test('live lease skips delivery, expired lease permits retry', async () => {
  const { sqlite, env, add } = fixture();
  try {
    env.REMINDER_EMAIL_TO = 'one@example.com';
    add('DUE', 'nova', '2026-11-14');
    sqlite.prepare('INSERT INTO reminder_deliveries VALUES (?, ?, ?, NULL)').run('2026-11-14', 'one@example.com', Date.now() + 60_000);
    assert.equal(await sendDailyReminders(env, timestamp, async () => { assert.fail('leased'); }), 0);
    sqlite.exec('UPDATE reminder_deliveries SET lease_until = 0');
    assert.equal(await sendDailyReminders(env, timestamp, async () => {}), 1);
  } finally { sqlite.close(); }
});
