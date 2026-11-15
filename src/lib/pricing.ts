/**
 * Výpočet výrobní a prodejní ceny betonového závaží a ARCANu.
 *
 * Jediný zdroj pravdy pro administraci (kalkulace, ceník řady, nabídky)
 * i pro budoucí konfigurátor. Modul nemá žádné importy, aby šel testovat
 * přímo v Node (`npm run test:unit`) a běžel v prohlížeči i ve Workeru.
 */

/** Hmotnost 1 m² ocelového plechu tloušťky 1 mm v kg. */
export const STEEL_KG_PER_M2_MM = 7.85;

/** Hmotnostní řada závaží: 500–2 000 kg po 100 kg. */
export const WEIGHTS: number[] = Array.from({ length: 16 }, (_, i) => 500 + i * 100);

export type ProductKind = 'zavazi' | 'arcan';

export interface SeriesRow {
  /** Hmotnost závaží v kg. */
  w: number;
  /** Plocha plechu pláště v m². */
  area: number;
  /** Tloušťka plechu v mm. */
  tl: number;
  /** Výztuž v kg. */
  vyztuz: number;
  /** Délka svarů v cm. */
  svary: number;
  /** Čas svařování v hodinách. */
  hSvar: number;
  /** Lití, broušení, lakování v hodinách. */
  hOst: number;
  /** Lakovaná plocha v m². */
  lak: number;
}

export type Geometry = Omit<SeriesRow, 'w'>;

export interface ColorOption {
  id: string;
  name: string;
  /** Cena barvy za m² lakované plochy. */
  m2: number;
  /** Pevný příplatek za kus (např. míchání odstínu). */
  fix: number;
}

export interface ComponentItem {
  id: string;
  name: string;
  price: number;
}

export interface DrawerType {
  /** Kapacita v jednotkách malé zásuvky; 0 = nepotvrzený typ pro veřejný konfigurátor. */
  units: number;
  id: string;
  name: string;
  size: string;
  price: number;
  kg: number;
  /** Montáž jedné zásuvky v hodinách. */
  h: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  price: number;
  kg: number;
}

export interface PricingConfig {
  mat: { plech: number; prorez: number; vyztuz: number; beton: number; betonHustota: number };
  svar: { cm: number; sazbaSvar: number; sazbaOst: number };
  fin: { rezie: number; marze: number; dph: number };
  doprava: { kcKm: number; nakladka: number; zpet: boolean };
  komponenty: ComponentItem[];
  colors: ColorOption[];
  series: SeriesRow[];
  arcan: {
    max: number;
    area: number;
    tl: number;
    svary: number;
    hSvar: number;
    hOst: number;
    drawers: DrawerType[];
    equip: EquipmentItem[];
  };
}

export interface CalcInput {
  product: ProductKind;
  weight: number;
  colorId: string;
  /** Přirážka k výrobním nákladům v %. `null` = výchozí z konfigurace. */
  marze?: number | null;
  /** Ruční úprava geometrie; jinak se bere z rozměrové řady. */
  geom?: Geometry | null;
  drawers?: Record<string, number>;
  equip?: Record<string, number>;
}

export type TransportMode = 'odber' | 'vlastni' | 'dopravce';

export interface TransportInput {
  mode: TransportMode;
  km?: number;
  fixed?: number;
}

export interface CostLine {
  group: string;
  name: string;
  qty: number;
  unit: 'kg' | 'm³' | 'm²' | 'h' | 'cm' | 'ks';
  price: number;
  total: number;
}

export interface Warning {
  level: 'bad' | 'warn';
  text: string;
}

export interface CalcResult {
  lines: CostLine[];
  direct: number;
  rezie: number;
  naklady: number;
  prirazka: number;
  cena: number;
  cenaSDph: number;
  zisk: number;
  marzePct: number;
  kcKg: number;
  mass: { steel: number; vybava: number; beton: number };
  betonM3: number;
  warnings: Warning[];
  ok: boolean;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const quarter = (n: number) => Math.round(n * 4) / 4;
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Dopočítá celou řadu z referenčního kusu 1 000 kg: plochy rostou s hmotností
 * na 2/3, svary a časy na 1/3, výztuž lineárně.
 */
export function seriesFromReference(ref: Geometry): SeriesRow[] {
  return WEIGHTS.map((w) => {
    const k = w / 1000;
    const a = Math.pow(k, 2 / 3);
    const l = Math.pow(k, 1 / 3);
    return {
      w,
      area: round(ref.area * a),
      tl: ref.tl,
      vyztuz: round(ref.vyztuz * k, 1),
      svary: Math.round((ref.svary * l) / 10) * 10,
      hSvar: quarter(ref.hSvar * l),
      hOst: quarter(ref.hOst * l),
      lak: round(ref.lak * a),
    };
  });
}

/** Orientační výchozí sazby. Před použitím pro nabídky je přepište skutečnými. */
export function defaultPricingConfig(): PricingConfig {
  return {
    mat: { plech: 32, prorez: 10, vyztuz: 30, beton: 3200, betonHustota: 2400 },
    svar: { cm: 1.5, sazbaSvar: 650, sazbaOst: 500 },
    fin: { rezie: 15, marze: 30, dph: 21 },
    doprava: { kcKm: 45, nakladka: 500, zpet: true },
    komponenty: [
      { id: 'k1', name: 'Čepy a úchyty do tříbodového závěsu', price: 1200 },
      { id: 'k2', name: 'CE štítek a dokumentace', price: 150 },
      { id: 'k3', name: 'Paleta a fixace pro přepravu', price: 300 },
    ],
    colors: [
      { id: 'c1', name: 'Černá (RAL 9005)', m2: 220, fix: 0 },
      { id: 'c2', name: 'Šedá (RAL 7016)', m2: 220, fix: 0 },
      { id: 'c3', name: 'Zelená John Deere', m2: 260, fix: 0 },
      { id: 'c4', name: 'Vlastní odstín RAL', m2: 280, fix: 1500 },
    ],
    series: seriesFromReference({ area: 3.4, tl: 5, vyztuz: 25, svary: 1200, hSvar: 5, hOst: 3, lak: 3.4 }),
    arcan: {
      max: 1500,
      area: 2.5,
      tl: 3,
      svary: 1500,
      hSvar: 10,
      hOst: 6,
      drawers: [
        { id: 'd1', units: 1, name: 'Malá', size: '40 × 30 × 10 cm', price: 1800, kg: 8, h: 0.5 },
        { id: 'd2', units: 2, name: 'Střední', size: '60 × 40 × 15 cm', price: 2600, kg: 12, h: 0.75 },
        { id: 'd3', units: 4, name: 'Velká', size: '80 × 50 × 20 cm', price: 3600, kg: 18, h: 1 },
      ],
      equip: [
        { id: 'e1', name: 'Svěrák na výsuvu', price: 3500, kg: 15 },
        { id: 'e2', name: 'LED osvětlení pracoviště', price: 2500, kg: 3 },
        { id: 'e3', name: 'Elektroinstalace 12/24 V se zásuvkami', price: 3000, kg: 4 },
        { id: 'e4', name: 'Měnič na 230 V', price: 6000, kg: 6 },
        { id: 'e5', name: 'Nádrž na vodu s výpustí', price: 3000, kg: 10 },
        { id: 'e6', name: 'Hasicí přístroj', price: 1200, kg: 9 },
        { id: 'e7', name: 'Sada nářadí', price: 15000, kg: 25 },
      ],
    },
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Sloučí uloženou konfiguraci s výchozí, aby nová pole přidaná v kódu
 * nechyběla a poškozená data nespadla. Neznámé klíče zahodí.
 */
export function normalizeConfig(raw: unknown): PricingConfig {
  const base = defaultPricingConfig();
  if (!isObject(raw)) return base;
  const numObj = <T extends Record<string, number | boolean>>(def: T, src: unknown): T => {
    const out = { ...def };
    if (!isObject(src)) return out;
    for (const key of Object.keys(def) as (keyof T)[]) {
      const v = src[key as string];
      if (typeof def[key] === 'boolean') {
        if (typeof v === 'boolean') out[key] = v as T[keyof T];
      } else if (v !== undefined && v !== null && v !== '') {
        out[key] = num(v) as T[keyof T];
      }
    }
    return out;
  };
  const list = <T>(src: unknown, map: (x: Record<string, unknown>, i: number) => T, fallback: T[]): T[] =>
    Array.isArray(src) ? src.filter(isObject).map(map) : fallback;
  const str = (v: unknown, d = '') => (typeof v === 'string' ? v : v == null ? d : String(v));
  const id = (v: unknown, prefix: string, i: number) => str(v) || `${prefix}${i + 1}`;

  const arcanRaw = isObject(raw.arcan) ? raw.arcan : {};
  const seriesRaw = Array.isArray(raw.series) ? raw.series.filter(isObject) : [];
  const series = WEIGHTS.map((w) => {
    const found = seriesRaw.find((r) => num(r.w) === w);
    const def = base.series.find((r) => r.w === w)!;
    return found ? { ...numObj({ ...def }, found), w } : def;
  });

  return {
    mat: numObj(base.mat, raw.mat),
    svar: numObj(base.svar, raw.svar),
    fin: numObj(base.fin, raw.fin),
    doprava: numObj(base.doprava, raw.doprava),
    komponenty: list(raw.komponenty, (x, i) => ({ id: id(x.id, 'k', i), name: str(x.name), price: num(x.price) }), base.komponenty),
    colors: list(raw.colors, (x, i) => ({ id: id(x.id, 'c', i), name: str(x.name), m2: num(x.m2), fix: num(x.fix) }), base.colors),
    series,
    arcan: {
      ...numObj(
        { max: base.arcan.max, area: base.arcan.area, tl: base.arcan.tl, svary: base.arcan.svary, hSvar: base.arcan.hSvar, hOst: base.arcan.hOst },
        arcanRaw,
      ),
      drawers: list(
        arcanRaw.drawers,
        (x, i) => ({ id: id(x.id, 'd', i), name: str(x.name), size: str(x.size), units: x.units === undefined ? (base.arcan.drawers.find((d) => d.id === x.id)?.units ?? 0) : num(x.units), price: num(x.price), kg: num(x.kg), h: num(x.h) }),
        base.arcan.drawers,
      ),
      equip: list(arcanRaw.equip, (x, i) => ({ id: id(x.id, 'e', i), name: str(x.name), price: num(x.price), kg: num(x.kg) }), base.arcan.equip),
    },
  };
}

export function geometryFor(config: PricingConfig, weight: number): Geometry {
  const row = config.series.find((r) => r.w === weight) ?? config.series[0];
  const { w: _w, ...geom } = row;
  return geom;
}

export function allowedWeights(config: PricingConfig, product: ProductKind): number[] {
  return product === 'arcan' ? WEIGHTS.filter((w) => w <= config.arcan.max) : WEIGHTS;
}

export function colorById(config: PricingConfig, colorId: string): ColorOption | undefined {
  return config.colors.find((c) => c.id === colorId) ?? config.colors[0];
}

/** Výpočet jednoho kusu. Doprava se počítá zvlášť za celou objednávku. */
export function calculate(config: PricingConfig, input: CalcInput): CalcResult {
  const arcan = input.product === 'arcan';
  const g = input.geom ?? geometryFor(config, input.weight);
  const lines: CostLine[] = [];
  const add = (group: string, name: string, qty: number, unit: CostLine['unit'], price: number) => {
    lines.push({ group, name, qty, unit, price, total: qty * price });
  };

  const plechKg = g.area * g.tl * STEEL_KG_PER_M2_MM;
  const boxKg = arcan ? config.arcan.area * config.arcan.tl * STEEL_KG_PER_M2_MM : 0;
  const nakupKg = (plechKg + boxKg) * (1 + config.mat.prorez / 100);
  add(
    'Materiál',
    `Plech ${g.tl} mm${arcan ? ` + box ${config.arcan.tl} mm` : ''}, vč. ${config.mat.prorez} % prořezu`,
    nakupKg,
    'kg',
    config.mat.plech,
  );
  if (g.vyztuz > 0) add('Materiál', 'Výztuž', g.vyztuz, 'kg', config.mat.vyztuz);

  let drawersKg = 0;
  let drawersH = 0;
  let equipKg = 0;
  if (arcan) {
    for (const d of config.arcan.drawers) {
      const n = Math.max(0, Math.round(num(input.drawers?.[d.id])));
      if (n > 0) {
        add('ARCAN výbava', `Zásuvka ${d.name}${d.size ? ` (${d.size})` : ''}`, n, 'ks', d.price);
        drawersKg += n * d.kg;
        drawersH += n * d.h;
      }
    }
    for (const e of config.arcan.equip) {
      const n = Math.max(0, Math.round(num(input.equip?.[e.id])));
      if (n > 0) {
        add('ARCAN výbava', e.name, n, 'ks', e.price);
        equipKg += n * e.kg;
      }
    }
  }

  const steelKg = plechKg + boxKg + (g.vyztuz || 0);
  const vybavaKg = drawersKg + equipKg;
  const betonKg = input.weight - steelKg - vybavaKg;
  const betonM3 = Math.max(0, betonKg) / (config.mat.betonHustota || 2400);
  add('Materiál', `Beton (${Math.round(Math.max(0, betonKg))} kg)`, betonM3, 'm³', config.mat.beton);

  const color = colorById(config, input.colorId);
  if (color) {
    add('Povrchová úprava', `Barva: ${color.name}`, g.lak + (arcan ? config.arcan.area : 0), 'm²', color.m2);
    if (color.fix > 0) add('Povrchová úprava', 'Příplatek za odstín', 1, 'ks', color.fix);
  }

  add('Svařování', 'Svary (drát, plyn, opotřebení)', g.svary + (arcan ? config.arcan.svary : 0), 'cm', config.svar.cm);
  add('Svařování', 'Čas svařování', g.hSvar + (arcan ? config.arcan.hSvar : 0), 'h', config.svar.sazbaSvar);
  add('Ostatní práce', 'Lití, broušení, lakování', g.hOst, 'h', config.svar.sazbaOst);
  if (arcan) {
    add('Ostatní práce', 'Kompletace ARCANu a elektro', config.arcan.hOst, 'h', config.svar.sazbaOst);
    if (drawersH > 0) add('Ostatní práce', 'Montáž zásuvek', drawersH, 'h', config.svar.sazbaOst);
  }
  for (const k of config.komponenty) if (k.price) add('Komponenty', k.name, 1, 'ks', k.price);

  const direct = lines.reduce((sum, l) => sum + l.total, 0);
  const rezie = (direct * config.fin.rezie) / 100;
  const naklady = direct + rezie;
  const prirazka = input.marze === null || input.marze === undefined ? config.fin.marze : num(input.marze);
  const cena = naklady * (1 + prirazka / 100);

  const warnings: Warning[] = [];
  if (arcan && input.weight > config.arcan.max) {
    warnings.push({ level: 'bad', text: `ARCAN může vážit nejvýše ${config.arcan.max} kg. Snižte hmotnost.` });
  }
  if (betonKg < 0) {
    warnings.push({
      level: 'bad',
      text: `Ocel a výbava váží ${Math.round(steelKg + vybavaKg)} kg, víc než zvolených ${input.weight} kg. Zvyšte hmotnost nebo uberte výbavu.`,
    });
  } else if (betonKg < input.weight * 0.3) {
    warnings.push({ level: 'warn', text: 'Beton tvoří méně než 30 % hmotnosti. Ověřte, že se do pláště vejdou zásuvky i výbava.' });
  }

  return {
    lines,
    direct,
    rezie,
    naklady,
    prirazka,
    cena,
    cenaSDph: cena * (1 + config.fin.dph / 100),
    zisk: cena - naklady,
    marzePct: cena ? ((cena - naklady) / cena) * 100 : 0,
    kcKg: input.weight ? cena / input.weight : 0,
    mass: { steel: steelKg, vybava: vybavaKg, beton: betonKg },
    betonM3,
    warnings,
    ok: !warnings.some((w) => w.level === 'bad'),
  };
}

export function transportCost(config: PricingConfig, t: TransportInput): { cost: number; label: string } {
  if (t.mode === 'odber') return { cost: 0, label: 'Osobní odběr ve Vysokém Mýtě' };
  if (t.mode === 'dopravce') return { cost: Math.max(0, num(t.fixed)), label: 'Externí dopravce' };
  const km = Math.max(0, num(t.km));
  const factor = config.doprava.zpet ? 2 : 1;
  return {
    cost: km * factor * config.doprava.kcKm + config.doprava.nakladka,
    label: `Vlastní doprava ${km} km${config.doprava.zpet ? ' (tam i zpět)' : ''} + nakládka`,
  };
}

/** Popis konfigurace pro nabídku a CRM, např. „ARCAN 1 200 kg, Zelená John Deere, 4× zásuvka Střední“. */
export function describeConfiguration(config: PricingConfig, input: CalcInput): string {
  const kg = String(input.weight).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const parts = [`${input.product === 'arcan' ? 'ARCAN' : 'Betonové závaží'} ${kg} kg`];
  const color = colorById(config, input.colorId);
  if (color) parts.push(color.name);
  if (input.product === 'arcan') {
    for (const d of config.arcan.drawers) {
      const n = Math.round(num(input.drawers?.[d.id]));
      if (n > 0) parts.push(`${n}× zásuvka ${d.name}`);
    }
    for (const e of config.arcan.equip) {
      const n = Math.round(num(input.equip?.[e.id]));
      if (n > 0) parts.push(n > 1 ? `${n}× ${e.name}` : e.name);
    }
  }
  return parts.join(', ');
}
