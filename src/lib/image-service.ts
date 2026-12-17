import type { ExternalImageService, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import manifest from '../data/image-variants.json';
import { variantPath } from './image-variants';

// Runtime služba pro stránky renderované na požádání: místo /_image (které na Cloudflare
// vrací originál) odkáže na předgenerovanou variantu z scripts/generate-image-variants.mjs.
const service: ExternalImageService = {
  ...baseService,
  getURL(options: ImageTransform, imageConfig, logger) {
    const src = typeof options.src === 'string' ? options.src : options.src.src;
    const width = typeof options.width === 'number' ? options.width : undefined;
    return variantPath(manifest, src, width, options.format) ?? baseService.getURL(options, imageConfig, logger);
  },
};

export default service;
