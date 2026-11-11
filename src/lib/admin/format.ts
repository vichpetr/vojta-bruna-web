/** Formátování pro administraci (česká čísla, data a měna). */

const nfCache = new Map<number, Intl.NumberFormat>();
export function fmt(n: number | null | undefined, decimals = 0): string {
  let nf = nfCache.get(decimals);
  if (!nf) {
    nf = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    nfCache.set(decimals, nf);
  }
  return nf.format(n ?? 0);
}

export function kc(n: number | null | undefined): string {
  return `${fmt(Math.round(n ?? 0))} Kč`;
}

/** Datum z D1 (UTC ISO bez zóny) v pražském čase. */
export function dateTime(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value.includes('T') || value.endsWith('Z') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function date(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T12:00:00Z` : value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague' });
}

/** Dnešek v Praze jako YYYY-MM-DD. */
export function todayPrague(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
}
