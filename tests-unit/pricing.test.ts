import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate,
  defaultPricingConfig,
  normalizeConfig,
  transportCost,
  WEIGHTS,
  allowedWeights,
  describeConfiguration,
} from '../src/lib/pricing.ts';

const config = defaultPricingConfig();
const arcanInput = {
  product: 'arcan' as const,
  weight: 1000,
  colorId: 'c3',
  drawers: { d2: 4, d3: 2 },
  equip: { e1: 1, e2: 1, e3: 1, e5: 1, e6: 1 },
};

test('řada má 16 hmotností 500–2000 kg', () => {
  assert.equal(WEIGHTS.length, 16);
  assert.equal(WEIGHTS[0], 500);
  assert.equal(WEIGHTS.at(-1), 2000);
  assert.equal(config.series.length, 16);
});

test('ARCAN 1 000 kg s výchozí výbavou odpovídá kalkulačce', () => {
  const r = calculate(config, arcanInput);
  assert.equal(Math.round(r.cena), 94455);
  assert.equal(Math.round(r.naklady), 72658);
  assert.ok(r.ok);
  assert.equal(Math.round(r.mass.beton), 658);
});

test('součet hmotností dává zvolenou hmotnost', () => {
  const r = calculate(config, { product: 'zavazi', weight: 1200, colorId: 'c1' });
  const total = r.mass.steel + r.mass.vybava + r.mass.beton;
  assert.ok(Math.abs(total - 1200) < 1e-9);
  assert.equal(r.mass.vybava, 0);
});

test('ARCAN nad limit je chyba a řada končí na 1 500 kg', () => {
  const r = calculate(config, { ...arcanInput, weight: 1800 });
  assert.equal(r.ok, false);
  assert.equal(allowedWeights(config, 'arcan').at(-1), 1500);
});

test('příliš mnoho výbavy na malé závaží je chyba', () => {
  const r = calculate(config, { ...arcanInput, weight: 500, drawers: { d3: 20 } });
  assert.equal(r.ok, false);
  assert.ok(r.mass.beton < 0);
});

test('vlastní přirážka přepíše výchozí', () => {
  const a = calculate(config, { product: 'zavazi', weight: 1000, colorId: 'c1', marze: 0 });
  assert.ok(Math.abs(a.cena - a.naklady) < 1e-9);
});

test('doprava tam i zpět s nakládkou', () => {
  assert.equal(transportCost(config, { mode: 'vlastni', km: 100 }).cost, 100 * 2 * 45 + 500);
  assert.equal(transportCost(config, { mode: 'odber' }).cost, 0);
  assert.equal(transportCost(config, { mode: 'dopravce', fixed: 3500 }).cost, 3500);
});

test('normalizace doplní chybějící pole a zahodí nesmysly', () => {
  const n = normalizeConfig({ mat: { plech: '40', neznamy: 1 }, series: 'x', arcan: { max: 1200 } });
  assert.equal(n.mat.plech, 40);
  assert.equal(n.mat.beton, 3200);
  assert.equal(n.series.length, 16);
  assert.equal(n.arcan.max, 1200);
  assert.equal(n.arcan.drawers.length, 3);
  assert.deepEqual(normalizeConfig(null), defaultPricingConfig());
});

test('popis konfigurace', () => {
  assert.equal(
    describeConfiguration(config, { product: 'arcan', weight: 1200, colorId: 'c3', drawers: { d2: 4 }, equip: { e1: 1 } }),
    'ARCAN 1 200 kg, Zelená John Deere, 4× zásuvka Střední, Svěrák na výsuvu',
  );
});

test('saved drawer types retain confirmed capacities after normalization', () => {
  const legacy = JSON.parse(JSON.stringify(config));
  for (const d of legacy.arcan.drawers) delete d.units;
  assert.deepEqual(normalizeConfig(legacy).arcan.drawers.map((d) => d.units), [1, 2, 4]);
  legacy.arcan.drawers.push({ id: 'custom', name: 'Nepotvrzená' });
  assert.equal(normalizeConfig(legacy).arcan.drawers.at(-1)?.units, 0);
});
