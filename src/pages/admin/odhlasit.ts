import type { APIRoute } from 'astro';
import { endSession } from '../../lib/admin/auth';

export const prerender = false;

export const POST: APIRoute = ({ cookies, url, redirect }) => {
  endSession(cookies, url);
  return redirect('/admin/prihlaseni', 302);
};
