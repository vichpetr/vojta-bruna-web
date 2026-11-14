export type Reminder = {
  id: number;
  number: string;
  next_action_at: string;
  next_action_note: string | null;
  who: string | null;
};

type ReminderMail = { to: string; subject: string; text: string; html: string };
type ReminderEnv = {
  DB?: D1Database;
  REMINDER_EMAILS_ENABLED?: string;
  REMINDER_EMAIL_TO?: string;
};

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function reminderDay(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
}

export async function sendDailyReminders(
  env: ReminderEnv,
  timestamp: number,
  send: (mail: ReminderMail) => Promise<void>,
): Promise<number> {
  if (env.REMINDER_EMAILS_ENABLED !== 'true') return 0;
  if (!env.DB) throw new Error('Reminder database missing');
  const recipients = [...new Set((env.REMINDER_EMAIL_TO ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (!recipients.length || recipients.some((s) => !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(s))) {
    throw new Error('Reminder recipients missing or invalid');
  }
  const db = env.DB;
  const day = reminderDay(timestamp);
  const { results } = await db.prepare(`SELECT i.id, i.number, i.next_action_at, i.next_action_note,
      COALESCE(c.name, i.contact_company, i.contact_name) AS who
    FROM inquiries i LEFT JOIN customers c ON c.id = i.customer_id
    WHERE i.status IN ('nova', 'kontaktovano', 'nabidka') AND i.next_action_at <= ?
    ORDER BY i.next_action_at, i.id LIMIT 101`).bind(day).all<Reminder>();
  if (!results.length) return 0;
  const items = results.slice(0, 100);
  const more = results.length > 100 ? '\nDalší připomínky najdete v administraci.' : '';
  const base = 'https://bru-tech.cz/admin';
  const lines = items.map((r) => `${r.next_action_at < day ? 'Po termínu' : 'Dnes'} ${r.next_action_at} · ${r.number} · ${r.who ?? ''}\n${r.next_action_note ?? ''}\n${base}/poptavky/${r.id}`);
  const text = `BRUTECH — připomínky na ${day}\n\n${lines.join('\n\n')}${more}\n\n${base}`;
  const html = `<h1>BRUTECH — připomínky na ${day}</h1><ul>${items.map((r) => `<li><a href="${base}/poptavky/${r.id}">${escape(r.number)}</a> · ${r.next_action_at < day ? 'Po termínu' : 'Dnes'} ${escape(r.next_action_at)} · ${escape(r.who)}<p>${escape(r.next_action_note)}</p></li>`).join('')}</ul><p>${escape(more)}</p><p><a href="${base}">Otevřít administraci</a></p>`;
  let delivered = 0;
  const failures: unknown[] = [];
  for (const recipient of recipients) {
    const now = Date.now();
    const claim = await db.prepare(`INSERT INTO reminder_deliveries (day, recipient, lease_until)
      VALUES (?, ?, ?) ON CONFLICT(day, recipient) DO UPDATE SET lease_until = excluded.lease_until
      WHERE reminder_deliveries.sent_at IS NULL AND reminder_deliveries.lease_until < ?`)
      .bind(day, recipient, now + 15 * 60_000, now).run();
    if (!claim.meta.changes) continue;
    try {
      await send({ to: recipient, subject: `BRUTECH — připomínky ${day}`, text, html });
      await db.prepare(`UPDATE reminder_deliveries SET sent_at = datetime('now') WHERE day = ? AND recipient = ?`)
        .bind(day, recipient).run();
      delivered++;
    } catch (error) {
      await db.prepare('DELETE FROM reminder_deliveries WHERE day = ? AND recipient = ? AND sent_at IS NULL')
        .bind(day, recipient).run();
      failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Reminder delivery failed');
  return delivered;
}
