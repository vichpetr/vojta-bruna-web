export async function purgeExpiredInquiries(db: D1Database, timestamp: number): Promise<number> {
  const cutoff = new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ');
  const eligible = `SELECT i.id FROM inquiries i WHERE i.status = 'odmitnuto' AND i.closed_at IS NOT NULL
    AND datetime(i.closed_at, '+12 months') <= ?
    AND NOT EXISTS (SELECT 1 FROM quotes q WHERE q.inquiry_id = i.id AND (q.status = 'prijato' OR q.accepted_at IS NOT NULL))`;
  const result = await db.batch([
    db.prepare(`UPDATE inquiries SET attribution = NULL, source_id = NULL, analytics_consent_at = NULL
      WHERE analytics_consent_at IS NOT NULL AND datetime(analytics_consent_at, '+12 months') <= ?`).bind(cutoff),
    db.prepare(`DELETE FROM inquiry_events WHERE inquiry_id IN (${eligible})`).bind(cutoff),
    db.prepare(`DELETE FROM quotes WHERE inquiry_id IN (${eligible})`).bind(cutoff),
    db.prepare(`DELETE FROM inquiries WHERE id IN (${eligible})`).bind(cutoff),
  ]);
  return result[3].meta.changes ?? 0;
}
