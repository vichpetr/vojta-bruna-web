import weightsBlackWorkshop from '../assets/products/zavazi/cerne-zavazi-v-dilne.jpg';
import weightsGreen1500 from '../assets/products/zavazi/zelene-1500-kg.jpg';
import weightsBlack1200 from '../assets/products/zavazi/cerne-1200-kg.jpg';
import weightsBlack500 from '../assets/products/zavazi/cerne-500-kg.jpg';
import weightsBlack800 from '../assets/products/zavazi/cerne-800-kg.jpg';
import weightsGreen800 from '../assets/products/zavazi/zelene-800-kg.jpg';
import weightsGreen1200 from '../assets/products/zavazi/zelene-1200-kg.jpg';
import weightsBlackWorkshop2 from '../assets/products/zavazi/cerne-zavazi-dilna.jpg';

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
  'betonova-zavazi': {
    hero: {
      image: weightsGreen1500,
      alt: 'Zelené betonové závaží 1500 kg s třmenem pro tříbodový závěs',
    },
    card: {
      image: weightsGreen1500,
      alt: 'Zelené betonové závaží 1500 kg do tříbodového závěsu traktoru',
    },
    functions: {
      univerzalni: { image: weightsGreen800, alt: 'Zelené betonové závaží 800 kg s třmenem pro tříbodový závěs' },
      hmotnost: { image: weightsBlack500, alt: 'Černé betonové závaží s vyznačenou hmotností 500 kg' },
      zpracovani: { image: weightsBlack800, alt: 'Černé betonové závaží 800 kg, detail plechového pláště a svarů' },
      ce: { image: weightsBlack1200, alt: 'Černé betonové závaží 1200 kg s reflexními výstražnými pruhy' },
    },
    gallery: [
      { image: weightsGreen1500, alt: 'Zelené betonové závaží 1500 kg', caption: 'Zelené provedení, 1 500 kg' },
      { image: weightsBlack500, alt: 'Černé betonové závaží 500 kg s reflexními pruhy', caption: 'Černé provedení, 500 kg' },
      { image: weightsBlack800, alt: 'Černé betonové závaží 800 kg', caption: 'Černé provedení, 800 kg' },
      { image: weightsGreen800, alt: 'Zelené betonové závaží 800 kg', caption: 'Zelené provedení, 800 kg' },
      { image: weightsBlack1200, alt: 'Černé betonové závaží 1200 kg', caption: 'Černé provedení, 1 200 kg' },
      { image: weightsGreen1200, alt: 'Zelené betonové závaží 1200 kg', caption: 'Zelené provedení, 1 200 kg' },
      { image: weightsBlackWorkshop, alt: 'Černé betonové závaží v dílně, vzadu zelená závaží 500 a 1000 kg', caption: 'Hotová závaží v dílně' },
      { image: weightsBlackWorkshop2, alt: 'Černé betonové závaží v dílně', caption: 'Černé závaží s reflexním značením' },
    ],
    schema: [weightsGreen1500, weightsBlack500, weightsGreen800],
  },
};
