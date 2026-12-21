import type { APIRoute } from 'astro';
import products from '../../data/products.json';
import { productMarkdown } from '../../lib/agents/content';

export const prerender = true;
export const getStaticPaths = () => products.map((p) => ({ params: { slug: p.slug } }));

export const GET: APIRoute = ({ params }) =>
  new Response(productMarkdown(params.slug!), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
