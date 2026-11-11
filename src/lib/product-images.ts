import arcanHero from '../assets/products/arcan/arcan-celni-zavazi-na-traktoru.jpg';
import arcanOnTractor from '../assets/products/arcan/arcan-na-traktoru-celkovy-pohled.jpg';
import arcanDrawers from '../assets/products/arcan/arcan-vysunute-zasuvky-a-sverak.jpg';
import arcanNight from '../assets/products/arcan/arcan-osvetleni-za-tmy.jpg';
import arcanNightDrawers from '../assets/products/arcan/arcan-osvetlene-zasuvky.jpg';
import arcanWater from '../assets/products/arcan/arcan-zasuvka-s-vodou-a-hygienou.jpg';
import arcanViseFront from '../assets/products/arcan/arcan-sverak-a-zasuvky-zepredu.jpg';
import arcanViseDetail from '../assets/products/arcan/arcan-sverak-detail.jpg';
import arcanCordless from '../assets/products/arcan/arcan-zasuvka-aku-naradi.jpg';
import arcanTools from '../assets/products/arcan/arcan-zasuvka-naradi-a-hasici-pristroj.jpg';

export type ProductPhoto = {
  image: ImageMetadata;
  alt: string;
  /** Zobrazení fotky v rámečku: `contain` pro dokumenty, které se nesmí oříznout. */
  fit?: 'cover' | 'contain';
};

export type ProductGalleryPhoto = ProductPhoto & { caption: string };

export type ProductImages = {
  hero: ProductPhoto;
  /** Fotky k jednotlivým funkcím podle `functions[].id` z products.json. */
  functions: Record<string, ProductPhoto>;
  gallery: ProductGalleryPhoto[];
  /** Fotky pro strukturovaná data (schema.org Product). */
  schema: ImageMetadata[];
  /** Fotka produktu v přehledu produktů na úvodní stránce. */
  card: ProductPhoto;
};

export const productImages: Record<string, ProductImages> = {
  arcan: {
    hero: {
      image: arcanHero,
      alt: 'ARCAN – ocelové závaží s mobilní dílnou nasazené na přední závěs traktoru',
    },
    card: {
      image: arcanOnTractor,
      alt: 'Traktor s předním závažím ARCAN, které je zároveň mobilní dílnou',
    },
    functions: {
      zavazi: { image: arcanOnTractor, alt: 'Traktor s předním závažím ARCAN při práci na louce' },
      dilna: { image: arcanDrawers, alt: 'ARCAN s vysunutými zásuvkami na nářadí a vysunutým svěrákem' },
      energie: { image: arcanNight, alt: 'Osvětlený ARCAN za tmy' },
      voda: {
        image: arcanWater,
        alt: 'Vysunutá zásuvka ARCANu s nádrží na vodu a dávkovačem na mytí rukou',
      },
    },
    gallery: [
      { image: arcanViseFront, alt: 'ARCAN zepředu s vysunutým svěrákem a zásuvkami z obou stran', caption: 'Zásuvky z obou stran a vysunutý svěrák' },
      { image: arcanViseDetail, alt: 'Detail vysunutého svěráku na ARCANu', caption: 'Svěrák a pracovní plocha jako ponk' },
      { image: arcanCordless, alt: 'Zásuvka ARCANu s akumulátorovým nářadím a nabíječkou', caption: 'Akumulátorové nářadí po ruce' },
      { image: arcanTools, alt: 'Zásuvka ARCANu s ručním nářadím a hasicím přístrojem', caption: 'Nářadí a hasicí přístroj' },
      { image: arcanNightDrawers, alt: 'Osvětlené vysunuté zásuvky ARCANu za tmy', caption: 'Osvětlení pro práci za šera' },
      { image: arcanHero, alt: 'ARCAN na traktoru, pohled na boční roletu a reflexní plochu', caption: 'Robustní svařená ocel' },
    ],
    schema: [arcanHero, arcanOnTractor, arcanDrawers],
  },
};
