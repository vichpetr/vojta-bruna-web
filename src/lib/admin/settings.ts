import { defaultPricingConfig, normalizeConfig, type PricingConfig } from '../pricing.ts';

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

/** Opt-in only: absent, invalid or unavailable settings keep the existing public flow. */
export async function publicIntakeEnabled(db?: D1Database | null): Promise<boolean> {
  if (!db) return false;
  try {
    const row = await db.prepare("SELECT value FROM settings WHERE key = 'public_intake'").first<{ value: string }>();
    return row?.value === 'true';
  } catch { return false; }
}

export async function savePublicIntake(db: D1Database, enabled: boolean, by: string): Promise<void> {
  const value = JSON.stringify(enabled);
  await db.batch([
    db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('public_intake', ?, datetime('now'), ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by").bind(value, by),
    db.prepare("INSERT INTO settings_history (key, value, updated_by) VALUES ('public_intake', ?, ?)").bind(value, by),
  ]);
}
