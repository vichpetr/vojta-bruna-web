import type { APIRoute } from 'astro';
import { SKILL_MD } from '../../../../lib/agents/content';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(SKILL_MD, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
