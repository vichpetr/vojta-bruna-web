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
import weightsCertificate from '../assets/products/zavazi/prohlaseni-o-shode-ce.webp';
import weightsReinforcement from '../assets/products/zavazi/vnitrni-vyztuz-1.webp';
import weightsReinforcementDetail from '../assets/products/zavazi/vnitrni-vyztuz-2.webp';
import weightsBlack800 from '../assets/products/zavazi/cerne-800-kg.webp';
import weightsGreen from '../assets/products/zavazi/zelene-zavazi.webp';
import weightsBlack from '../assets/products/zavazi/cerne-zavazi.webp';
import weightsBlackDetail from '../assets/products/zavazi/cerne-zavazi-detail.webp';
import weightsGreyBlack from '../assets/products/zavazi/seda-cerne-zavazi.webp';
import weightsGreen1200 from '../assets/products/zavazi/zelene-1200-kg.webp';
import weightsGreen1200Side from '../assets/products/zavazi/zelene-1200-kg-bok.webp';
import weightsBlack500 from '../assets/products/zavazi/cerne-500-kg.webp';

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
  'betonova-zavazi': {
    hero: {
      image: weightsGreen,
      alt: 'Zelené betonové závaží do tříbodového závěsu traktoru s třmenem pro zavěšení',
    },
    card: {
      image: weightsGreen,
      alt: 'Zelené betonové závaží do tříbodového závěsu traktoru',
    },
    functions: {
      univerzalni: { image: weightsBlack500, alt: 'Černé betonové závaží 500 kg s třmenem pro tříbodový závěs' },
      hmotnost: { image: weightsBlack800, alt: 'Černé betonové závaží s vyznačenou hmotností 800 kg' },
      zpracovani: { image: weightsReinforcementDetail, alt: 'Vnitřní ocelová výztuž závaží svařená s plechovými bočnicemi před zalitím betonem' },
      ce: { image: weightsCertificate, alt: 'Prohlášení o shodě CE pro betonová závaží', fit: 'contain' },
    },
    gallery: [
      { image: weightsCertificate, alt: 'Prohlášení o shodě CE pro betonová závaží', caption: 'Prohlášení o shodě CE', fit: 'contain' },
      { image: weightsReinforcement, alt: 'Vnitřní ocelová výztuž závaží svařená s plechovým pláštěm', caption: 'Svařená vnitřní konstrukce' },
      { image: weightsReinforcementDetail, alt: 'Detail výztuže uvnitř plechového pláště závaží', caption: 'Výztuž před zalitím betonem' },
      { image: weightsBlack800, alt: 'Černé betonové závaží 800 kg', caption: 'Černé provedení, 800 kg' },
      { image: weightsGreen, alt: 'Zelené betonové závaží s třmenem pro tříbodový závěs', caption: 'Zelené provedení' },
      { image: weightsBlack, alt: 'Černé betonové závaží s třmenem pro tříbodový závěs', caption: 'Černé provedení' },
      { image: weightsBlackDetail, alt: 'Černé betonové závaží, boční pohled', caption: 'Pohled z boku' },
      { image: weightsGreyBlack, alt: 'Šedé a černé betonové závaží vedle sebe', caption: 'Šedé a černé provedení' },
      { image: weightsGreen1200, alt: 'Zelené betonové závaží 1200 kg', caption: 'Zelené provedení, 1 200 kg' },
      { image: weightsGreen1200Side, alt: 'Zelené betonové závaží 1200 kg, boční pohled', caption: 'Hmotnost vyznačená na závaží' },
      { image: weightsBlack500, alt: 'Černé betonové závaží 500 kg s vyznačenou hmotností', caption: 'Černé provedení, 500 kg' },
    ],
    schema: [weightsGreen, weightsBlack800, weightsGreen1200],
  },
};
