export type VariantManifest = Record<string, { hash: string; widths: number[] }>;

export const VARIANT_DIR = '_varianty';
export const WIDTHS = [480, 768, 1024, 1280, 1600, 2000];
/** Do 2000 px jen fotka přes celou šířku obrazovky, ostatní stačí do 1600 px (lightbox). */
export const FULL_WIDTH = ['hero-welder'];
export const SOURCE_DIRS = ['src/assets'];
export const SOURCE_FILES = ['public/images/hero-welder.jpg'];
/** ARCAN je na webu dočasně skrytý (commit df147f0); po jeho vrácení odebrat a skript spustit znovu. */
export const EXCLUDED_DIRS = ['src/assets/products/arcan'];

export const isSourceImage = (file: string) =>
  /\.(jpe?g|png|webp)$/i.test(file) && !EXCLUDED_DIRS.some((d) => file.replaceAll('\\', '/').includes(`${d}/`));

export const maxWidthOf = (stem: string) => (FULL_WIDTH.includes(stem) ? 2000 : 1600);

/** Název fotky bez cesty, přípony a hashe, který k ní Astro přidá při buildu (hero-welder.BM6UwQ8L.jpg). */
export function stemOf(src: string): string {
  const name = src.split('?')[0].split('/').pop() ?? '';
  return name.replace(/\.[a-z0-9]+$/i, '').replace(/\.[A-Za-z0-9_-]{8}$/, '');
}

/** Cesta k nejmenší předgenerované WebP variantě aspoň požadované šířky, jinak null. */
export function variantPath(
  manifest: VariantManifest,
  src: string,
  width: number | undefined,
  format: string | undefined,
): string | null {
  if (format !== 'webp') return null;
  const entry = manifest[stemOf(src)];
  if (!entry) return null;
  const largest = entry.widths.at(-1)!;
  const w = width ? (entry.widths.find((x) => x >= width) ?? largest) : largest;
  return `/${VARIANT_DIR}/${stemOf(src)}.${entry.hash}-${w}.webp`;
}
