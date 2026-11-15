export const attributionKeys = ['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export type Touch = Partial<Record<(typeof attributionKeys)[number], string>>;
export type Attribution = { first: Touch; last: Touch };

export function cleanTouch(raw: unknown): Touch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Touch = {};
  for (const key of attributionKeys) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'string' && /^[a-zA-Z0-9_.~-]{1,100}$/.test(value)) out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

export function sanitizeAttribution(raw: unknown, consent: unknown): Attribution | null {
  if (consent !== true || !raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const first = cleanTouch(r.first);
  const last = cleanTouch(r.last);
  return first && last ? { first, last } : null;
}
