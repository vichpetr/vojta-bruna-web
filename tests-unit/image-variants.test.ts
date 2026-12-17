import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { SOURCE_DIRS, SOURCE_FILES, VARIANT_DIR, isSourceImage, stemOf, variantPath, type VariantManifest } from '../src/lib/image-variants.ts';

const root = path.resolve(import.meta.dirname, '..');
const manifest: VariantManifest = JSON.parse(readFileSync(path.join(root, 'src/data/image-variants.json'), 'utf8'));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

test('stem ignores path, query, extension and the Astro build hash', () => {
  assert.equal(stemOf('/_astro/hero-welder.BM6UwQ8L.jpg'), 'hero-welder');
  assert.equal(stemOf('/@fs/home/x/src/assets/machines/pila.jpg?origWidth=1400&origFormat=jpg'), 'pila');
  assert.equal(stemOf('/_astro/migatronic_pi_350.a1B2c3D4.jpg'), 'migatronic_pi_350');
});

test('picks the smallest variant at least as wide as requested, only for webp', () => {
  const m: VariantManifest = { pila: { hash: 'abc', widths: [480, 768, 1024, 1400] } };
  assert.equal(variantPath(m, '/_astro/pila.a1B2c3D4.jpg', 640, 'webp'), `/${VARIANT_DIR}/pila.abc-768.webp`);
  assert.equal(variantPath(m, '/_astro/pila.a1B2c3D4.jpg', 480, 'webp'), `/${VARIANT_DIR}/pila.abc-480.webp`);
  assert.equal(variantPath(m, '/_astro/pila.a1B2c3D4.jpg', 2000, 'webp'), `/${VARIANT_DIR}/pila.abc-1400.webp`);
  assert.equal(variantPath(m, '/_astro/pila.a1B2c3D4.jpg', undefined, 'webp'), `/${VARIANT_DIR}/pila.abc-1400.webp`);
  assert.equal(variantPath(m, '/_astro/pila.a1B2c3D4.jpg', 1600, 'jpg'), null);
  assert.equal(variantPath(m, '/_astro/neznama.a1B2c3D4.jpg', 640, 'webp'), null);
});

test('every photo has up-to-date variants (run node scripts/generate-image-variants.mjs)', () => {
  const sources = [...SOURCE_DIRS.flatMap((d) => walk(path.join(root, d))), ...SOURCE_FILES.map((f) => path.join(root, f))]
    .filter(isSourceImage);
  assert.deepEqual(Object.keys(manifest).sort(), sources.map(stemOf).sort());
  for (const file of sources) {
    const entry = manifest[stemOf(file)];
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
    assert.equal(entry.hash, hash, `${file} se změnil`);
    for (const w of entry.widths) {
      assert.ok(existsSync(path.join(root, 'public', VARIANT_DIR, `${stemOf(file)}.${hash}-${w}.webp`)), `${file} ${w}`);
    }
  }
});
