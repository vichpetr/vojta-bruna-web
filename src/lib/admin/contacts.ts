/** Normalizace kontaktů pro párování zákazníků (bez závislostí, testovatelné v Node). */

export function normalizeEmail(value: unknown): string | null {
  const s = String(value ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

/**
 * Telefon do tvaru +420XXXXXXXXX. Devítimístné číslo bere jako české,
 * 00 na začátku převede na +. Nesmyslné vstupy vrátí null.
 */
export function normalizePhone(value: unknown): string | null {
  let s = String(value ?? '').replace(/[\s().-]/g, '');
  if (!s) return null;
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (/^\d{9}$/.test(s)) s = `+420${s}`;
  if (!/^\+\d{9,15}$/.test(s)) return null;
  return s;
}

/** IČO: 8 číslic (kratší doplní nulami zleva) s kontrolou kontrolní číslice. */
export function normalizeIco(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\s/g, '');
  if (!/^\d{1,8}$/.test(digits)) return null;
  const ico = digits.padStart(8, '0');
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(ico[i]) * (8 - i);
  const check = (11 - (sum % 11)) % 10;
  return check === Number(ico[7]) ? ico : null;
}

export function formatPhone(value: string | null | undefined): string {
  if (!value) return '';
  const m = /^\+420(\d{3})(\d{3})(\d{3})$/.exec(value);
  return m ? `+420 ${m[1]} ${m[2]} ${m[3]}` : value;
}
