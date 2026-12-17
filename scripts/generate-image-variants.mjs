// Předgeneruje zmenšené WebP varianty fotek do public/_varianty/ a zapíše jejich seznam
// do src/data/image-variants.json. Úvodní stránka a produkty se renderují na požádání,
// kde Astro (imageService 'compile') obrázky nezmenšuje; src/lib/image-service.ts pak
// místo /_image vrací tyto soubory. Spustit po přidání nebo změně fotky:
//   node scripts/generate-image-variants.mjs
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

import { SOURCE_DIRS, SOURCE_FILES, VARIANT_DIR, WIDTHS, isSourceImage, maxWidthOf, stemOf } from '../src/lib/image-variants.ts';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'public', VARIANT_DIR);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])),
  );
  return files.flat();
}

const sources = [
  ...(await Promise.all(SOURCE_DIRS.map((d) => walk(path.join(root, d))))).flat(),
  ...SOURCE_FILES.map((f) => path.join(root, f)),
].filter(isSourceImage).sort();

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const manifest = {};
for (const file of sources) {
  const stem = stemOf(file);
  if (manifest[stem]) throw new Error(`Dvě fotky se stejným názvem „${stem}“ – přejmenujte jednu z nich.`);
  const input = await readFile(file);
  const hash = createHash('sha256').update(input).digest('hex').slice(0, 10);
  const { width } = await sharp(input).metadata();
  const max = Math.min(width, maxWidthOf(stem));
  const widths = [...new Set([...WIDTHS.filter((w) => w < max), max])];
  for (const w of widths) {
    await sharp(input).rotate().resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 75 }).toFile(path.join(outDir, `${stem}.${hash}-${w}.webp`));
  }
  manifest[stem] = { hash, widths };
  console.log(`${path.relative(root, file)}: ${widths.join(', ')}`);
}

await writeFile(path.join(root, 'src/data/image-variants.json'), JSON.stringify(manifest, null, 2) + '\n');
