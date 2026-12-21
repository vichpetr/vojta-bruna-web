import type { APIRoute } from 'astro';
import { allServices, serviceMarkdown } from '../../lib/agents/content';

export const prerender = true;
export const getStaticPaths = () => allServices.map((s) => ({ params: { slug: s.slug } }));

export const GET: APIRoute = ({ params }) =>
  new Response(serviceMarkdown(params.slug!), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
