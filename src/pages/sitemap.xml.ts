import type { APIRoute } from 'astro';

export const prerender = false;

// @astrojs/sitemap generuje jen /sitemap-index.xml; obvyklou adresu přesměrujeme, ať nevrací 404.
export const GET: APIRoute = ({ redirect }) => redirect('/sitemap-index.xml', 301);
