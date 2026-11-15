import type { APIRoute } from 'astro';
import { requireDb } from '../../../lib/admin/db';
import { savePublicIntake } from '../../../lib/admin/settings';
export const prerender = false;
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const data = await request.formData();
  await savePublicIntake(requireDb(), data.get('enabled') === 'on', locals.admin!.email);
  return redirect('/admin/produkty', 303);
};
