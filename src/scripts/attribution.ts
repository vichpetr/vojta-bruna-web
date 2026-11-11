/**
 * Zdroj návštěvy pro CRM: při vstupu na web s parametry ze sledovacího odkazu
 * (src, UTM, gclid, fbclid) je uloží do sessionStorage – první a poslední vstup
 * v rámci otevřené záložky. Nic se neposílá, dokud návštěvník neodešle poptávku.
 * Bez souhlasu se nepoužívají cookies ani trvalé úložiště (viz tiket o souhlasu).
 */
const KEY = 'bt_attr';
const PARAMS = ['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid'] as const;

export type Touch = Partial<Record<(typeof PARAMS)[number] | 'landing' | 'referrer' | 'at', string>>;
export interface Attribution {
  first?: Touch;
  last?: Touch;
}

export function readAttribution(): Attribution | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Attribution) : null;
  } catch {
    return null;
  }
}

export function captureAttribution(): void {
  try {
    const url = new URL(window.location.href);
    const touch: Touch = {};
    for (const key of PARAMS) {
      const v = url.searchParams.get(key);
      if (v) touch[key] = v.slice(0, 200);
    }
    const ref = document.referrer ? new URL(document.referrer) : null;
    const external = ref && ref.host !== url.host;
    if (!Object.keys(touch).length && !(external && !readAttribution())) return;
    touch.landing = url.pathname;
    if (external && ref) touch.referrer = ref.host;
    touch.at = new Date().toISOString();
    const current = readAttribution();
    sessionStorage.setItem(KEY, JSON.stringify({ first: current?.first ?? touch, last: touch }));
  } catch {
    /* sessionStorage nemusí být dostupné (soukromý režim) – poptávka pak jen nemá zdroj */
  }
}
