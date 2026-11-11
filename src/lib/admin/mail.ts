import { env } from 'cloudflare:workers';
import { WorkerMailer, type EmailOptions } from 'worker-mailer';

/**
 * Odeslání e-mailu z administrace přes stejnou SMTP schránku jako kontaktní
 * formulář (noreply@bru-tech.cz na Seznam Email Profi). Odpovědi míří na info@.
 */
export async function sendAdminMail(mail: Omit<EmailOptions, 'from'>): Promise<void> {
  const password = env.SMTP_PASSWORD;
  if (!password) throw new Error('Chybí SMTP_PASSWORD.');
  const port = Number(env.SMTP_PORT) || 465;
  const user = env.SMTP_USER || 'noreply@bru-tech.cz';
  await WorkerMailer.send(
    {
      host: env.SMTP_HOST || 'smtp.seznam.cz',
      port,
      secure: port === 465,
      startTls: port === 587,
      credentials: { username: user, password },
      authType: ['plain', 'login'],
      socketTimeoutMs: 10_000,
      responseTimeoutMs: 10_000,
    },
    { ...mail, from: { name: 'BRUTECH', email: user } },
  );
}

export const escapeHtml = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
