import { env } from 'cloudflare:workers';

/** D1 databáze administrace, nebo null, když binding chybí (web pak běží dál bez CRM). */
export function getDb(): D1Database | null {
  return env.DB ?? null;
}

export class DbMissingError extends Error {
  constructor() {
    super('Databáze administrace (D1 binding DB) není nastavená.');
  }
}

export function requireDb(): D1Database {
  const db = getDb();
  if (!db) throw new DbMissingError();
  return db;
}

/**
 * Další číslo dokladu ve tvaru PREFIX-RRRR-NNN (POP-2026-001, NAB-2026-014).
 * Číslování začíná každý rok znovu. Unikátnost hlídá UNIQUE index tabulky.
 */
export async function nextNumber(db: D1Database, table: 'inquiries' | 'quotes', prefix: string, now = new Date()): Promise<string> {
  const year = now.getUTCFullYear();
  const like = `${prefix}-${year}-%`;
  const row = await db
    .prepare(`SELECT number FROM ${table} WHERE number LIKE ? ORDER BY length(number) DESC, number DESC LIMIT 1`)
    .bind(like)
    .first<{ number: string }>();
  const last = row ? parseInt(row.number.split('-').pop() ?? '0', 10) : 0;
  return `${prefix}-${year}-${String(last + 1).padStart(3, '0')}`;
}

/** Náhodný token pro veřejné odkazy (nabídka pro zákazníka). */
export function randomToken(bytes = 24): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
