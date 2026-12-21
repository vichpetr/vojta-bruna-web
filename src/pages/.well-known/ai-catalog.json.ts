import type { APIRoute } from 'astro';
import { AI_CATALOG } from '../../lib/agents/content';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(JSON.stringify(AI_CATALOG, null, 2), { headers: { 'Content-Type': 'application/ai-catalog+json' } });
