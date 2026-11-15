import { allowedWeights, calculate, describeConfiguration, type CalcInput, type PricingConfig } from './pricing.ts';

/** Ověřená veřejná varianta; interní kalkulace může modelovat i jiné hmotnosti. */
export const ARCAN_PUBLIC_WEIGHT = 1500;
export const ARCAN_DRAWER_CAPACITY = 8;
export function publicWeights(config: PricingConfig, product: 'zavazi' | 'arcan'): number[] {
  const weights = allowedWeights(config, product);
  return product === 'arcan' ? weights.filter((w) => w === ARCAN_PUBLIC_WEIGHT) : weights;
}
export function drawerCapacityValid(drawers: { id: string; units: number }[], counts: Record<string, number>): boolean {
  let used = 0;
  for (const [id, count] of Object.entries(counts)) {
    const units = drawers.find((d) => d.id === id)?.units ?? 0;
    if (!Number.isInteger(count) || count < 0 || !Number.isInteger(units) || units <= 0) return false;
    used += count * units;
  }
  return used <= ARCAN_DRAWER_CAPACITY;
}

export const KIND_PRODUCT = { zavazi: 'betonova-zavazi', arcan: 'arcan' };

export function siteColorFor(name: string): string {
  if (/^čern/i.test(name.trim())) return 'cerna';
  if (/^šed/i.test(name.trim())) return 'seda';
  if (/^zelen/i.test(name.trim())) return 'zelena-jd';
  return 'jina';
}

export function parseConfigurator(raw: unknown, config: PricingConfig): CalcInput | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const product = r.product === 'arcan' ? 'arcan' : r.product === 'zavazi' ? 'zavazi' : null;
  if (!product || typeof r.weight !== 'number' || !publicWeights(config, product).includes(r.weight)) return null;
  if (typeof r.colorId !== 'string' || !config.colors.some((c) => c.id === r.colorId)) return null;
  const counts = (src: unknown, ids: string[]): Record<string, number> | null => {
    if (src === undefined) return {};
    if (typeof src !== 'object' || src === null || Array.isArray(src)) return null;
    const out: Record<string, number> = {};
    for (const [id, value] of Object.entries(src)) {
      if (!ids.includes(id) || typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 20) return null;
      if (value > 0) out[id] = value;
    }
    return out;
  };
  const drawers = counts(r.drawers, config.arcan.drawers.map((d) => d.id));
  const equip = counts(r.equip, config.arcan.equip.map((e) => e.id));
  if (!drawers || !equip) return null;
  if (product === 'arcan' && (!drawerCapacityValid(config.arcan.drawers, drawers) || Object.values(equip).some((n) => n > 1))) return null;
  if (product === 'zavazi' && (Object.keys(drawers).length || Object.keys(equip).length)) return null;
  const input: CalcInput = { product, weight: r.weight, colorId: r.colorId, drawers, equip };
  return calculate(config, input).ok ? input : null;
}

export function configuratorSummary(config: PricingConfig, input: CalcInput): string {
  return describeConfiguration(config, input);
}
