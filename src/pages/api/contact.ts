import type { APIRoute } from 'astro';

export const prerender = false;

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

const FROM_EMAIL = 'noreply@bru-tech.cz';
const FROM_NAME = 'BRUTECH';
const TO_EMAIL = 'vojtech.bruna@bru-tech.cz';
const TO_NAME = 'Vojtěch Brůna';

const MAX_LENGTHS = { name: 100, email: 254, service: 100, message: 5000 };

type ContactPayload = {
  name: string;
  email: string;
  service: string;
  message: string;
};

/** Brevo renders htmlContent as markup, so every user-supplied value must be escaped. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function validate(data: unknown): { ok: true; value: ContactPayload } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'Neplatný formát požadavku.' };
  }

  const raw = data as Record<string, unknown>;
  const fields: ContactPayload = {
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    service: typeof raw.service === 'string' ? raw.service.trim() : '',
    message: typeof raw.message === 'string' ? raw.message.trim() : '',
  };

  if (raw.gdpr !== true) {
    return { ok: false, error: 'Je nutné potvrdit souhlas se zpracováním osobních údajů.' };
  }

  for (const [key, limit] of Object.entries(MAX_LENGTHS) as [keyof ContactPayload, number][]) {
    if (!fields[key]) return { ok: false, error: 'Vyplňte prosím všechna pole formuláře.' };
    if (fields[key].length > limit) return { ok: false, error: 'Některé pole je příliš dlouhé.' };
  }

  if (!isValidEmail(fields.email)) {
    return { ok: false, error: 'Zadejte prosím platnou e-mailovou adresu.' };
  }

  return { ok: true, value: fields };
}

async function sendViaBrevo(apiKey: string, payload: Record<string, unknown>): Promise<void> {
  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Brevo ${response.status}: ${await response.text()}`);
  }
}

function notificationEmail({ name, email, service, message }: ContactPayload) {
  return {
    sender: { name: `${FROM_NAME} web`, email: FROM_EMAIL },
    to: [{ email: TO_EMAIL, name: TO_NAME }],
    // Lets Vojtěch hit reply and reach the customer, while the envelope stays on our domain.
    replyTo: { email, name },
    subject: `Nová poptávka z webu – ${service}`,
    textContent: [
      `Jméno: ${name}`,
      `E-mail: ${email}`,
      `Typ služby: ${service}`,
      '',
      message,
    ].join('\n'),
    htmlContent: `<html><body style="font-family:sans-serif;line-height:1.6">
<h2 style="margin:0 0 16px">Nová poptávka z webu</h2>
<p><strong>Jméno:</strong> ${escapeHtml(name)}<br>
<strong>E-mail:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a><br>
<strong>Typ služby:</strong> ${escapeHtml(service)}</p>
<p><strong>Popis projektu:</strong><br>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
</body></html>`,
  };
}

function autoreplyEmail({ name, email, service, message }: ContactPayload) {
  return {
    sender: { name: FROM_NAME, email: FROM_EMAIL },
    to: [{ email, name }],
    replyTo: { email: TO_EMAIL, name: TO_NAME },
    subject: 'Potvrzení poptávky – BRUTECH',
    textContent: [
      `Dobrý den ${name},`,
      '',
      'děkujeme za vaši poptávku. Přijali jsme ji a ozveme se vám nejpozději do dvou pracovních dnů.',
      '',
      'Souhrn vaší poptávky:',
      `Typ služby: ${service}`,
      `Popis projektu: ${message}`,
      '',
      'S pozdravem',
      'Vojtěch Brůna, BRUTECH',
      'Libecina 29, 566 01 Vysoké Mýto',
      'Tel.: +420 776 023 295',
      '',
      'Tato zpráva byla vygenerována automaticky, neodpovídejte na ni prosím přímo –',
      `odpověď směřujte na ${TO_EMAIL}.`,
    ].join('\n'),
    htmlContent: `<html><body style="font-family:sans-serif;line-height:1.6">
<p>Dobrý den ${escapeHtml(name)},</p>
<p>děkujeme za vaši poptávku. Přijali jsme ji a ozveme se vám nejpozději do dvou pracovních dnů.</p>
<p><strong>Souhrn vaší poptávky:</strong><br>
<strong>Typ služby:</strong> ${escapeHtml(service)}<br>
<strong>Popis projektu:</strong><br>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
<p>S pozdravem<br>
<strong>Vojtěch Brůna, BRUTECH</strong><br>
Libecina 29, 566 01 Vysoké Mýto<br>
Tel.: +420 776 023 295</p>
<p style="color:#64748b;font-size:12px">Tato zpráva byla vygenerována automaticky, neodpovídejte na ni prosím přímo –
odpověď směřujte na <a href="mailto:${TO_EMAIL}">${TO_EMAIL}</a>.</p>
</body></html>`,
  };
}

export const POST: APIRoute = async ({ request, locals }) => {
  const apiKey = locals.runtime?.env?.BREVO_API_KEY ?? import.meta.env.BREVO_API_KEY;

  if (!apiKey) {
    console.error('BREVO_API_KEY is not configured');
    return json({ error: 'Odesílání e-mailů není nakonfigurováno.' }, 500);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Neplatný formát požadavku.' }, 400);
  }

  const result = validate(body);
  if (!result.ok) {
    return json({ error: result.error }, 400);
  }

  try {
    await sendViaBrevo(apiKey, notificationEmail(result.value));
  } catch (error) {
    console.error('Failed to send notification email:', error);
    return json({ error: 'Zprávu se nepodařilo odeslat. Zkuste to prosím znovu.' }, 502);
  }

  // The customer confirmation is a nicety — a failure here must not tell the
  // sender their enquiry was lost, because Vojtěch already has it.
  try {
    await sendViaBrevo(apiKey, autoreplyEmail(result.value));
  } catch (error) {
    console.error('Failed to send autoreply email:', error);
  }

  return json({ ok: true }, 200);
};
