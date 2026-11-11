import { normalizeIco } from './contacts';

export interface AresCompany {
  ico: string;
  name: string;
  dic: string | null;
  street: string | null;
  city: string | null;
  zip: string | null;
}

/** Načte firmu z ARES (veřejné REST API Ministerstva financí). Vrátí null, když IČO neexistuje. */
export async function fetchAres(icoRaw: string): Promise<AresCompany | null> {
  const ico = normalizeIco(icoRaw);
  if (!ico) return null;
  const res = await fetch(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${ico}`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ARES odpověděl ${res.status}`);
  const data = (await res.json()) as {
    ico?: string;
    obchodniJmeno?: string;
    dic?: string;
    sidlo?: {
      nazevUlice?: string;
      cisloDomovni?: number;
      cisloOrientacni?: number;
      nazevObce?: string;
      nazevCastiObce?: string;
      psc?: number;
      textovaAdresa?: string;
    };
  };
  const s = data.sidlo ?? {};
  const number = [s.cisloDomovni, s.cisloOrientacni].filter(Boolean).join('/');
  const streetName = s.nazevUlice ?? s.nazevCastiObce ?? '';
  const street = [streetName, number].filter(Boolean).join(' ') || null;
  const zip = s.psc ? String(s.psc).replace(/^(\d{3})(\d{2})$/, '$1 $2') : null;
  return {
    ico,
    name: data.obchodniJmeno ?? '',
    dic: data.dic ?? null,
    street,
    city: s.nazevObce ?? null,
    zip,
  };
}
