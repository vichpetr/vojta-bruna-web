import { allowedWeights, calculate, describeConfiguration, type CalcInput, type PricingConfig } from './pricing.ts';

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
  if (!product || typeof r.weight !== 'number' || !allowedWeights(config, product).includes(r.weight)) return null;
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
  if (product === 'zavazi' && (Object.keys(drawers).length || Object.keys(equip).length)) return null;
  const input: CalcInput = { product, weight: r.weight, colorId: r.colorId, drawers, equip };
  return calculate(config, input).ok ? input : null;
}

export function configuratorSummary(config: PricingConfig, input: CalcInput): string {
  return describeConfiguration(config, input);
}
