import { defaultPricingConfig, normalizeConfig, type PricingConfig } from '../pricing';

/** Načte sazby a konfiguraci produktů; bez uložené verze vrátí výchozí. */
export async function loadPricing(db: D1Database): Promise<{ config: PricingConfig; updatedAt: string | null; updatedBy: string | null }> {
  const row = await db
    .prepare(`SELECT value, updated_at, updated_by FROM settings WHERE key = 'pricing'`)
    .first<{ value: string; updated_at: string; updated_by: string | null }>();
  if (!row) return { config: defaultPricingConfig(), updatedAt: null, updatedBy: null };
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(row.value);
  } catch {
    parsed = null;
  }
  return { config: normalizeConfig(parsed), updatedAt: row.updated_at, updatedBy: row.updated_by };
}

export async function savePricing(db: D1Database, raw: unknown, by: string): Promise<PricingConfig> {
  const config = normalizeConfig(raw);
  const value = JSON.stringify(config);
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('pricing', ?, datetime('now'), ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      )
      .bind(value, by),
    db.prepare(`INSERT INTO settings_history (key, value, updated_by) VALUES ('pricing', ?, ?)`).bind(value, by),
  ]);
  return config;
}
