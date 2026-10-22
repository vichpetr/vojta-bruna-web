import type { APIRoute } from 'astro';
import products from '../../data/products.json';

export const prerender = false;

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

const FROM_EMAIL = 'noreply@bru-tech.cz';
const FROM_NAME = 'BRUTECH';
const TO_EMAIL = 'vojtech.bruna@bru-tech.cz';
const TO_NAME = 'Vojtěch Brůna';

const SITE_URL = 'https://bru-tech.cz';
const LOGO_URL = `${SITE_URL}/logo-brutech-email.png`;
const PHONE = '+420 776 023 295';
const ADDRESS = 'Libecina 29, 566 01 Vysoké Mýto';

/** Reject submissions sent sooner than this after the form rendered (bots are instant). */
const MIN_ELAPSED_MS = 2500;

/**
 * Email clients strip <style> blocks and ignore flexbox/grid, so the templates
 * below are table-based with inline styles only. Webfonts do not load either —
 * the stack falls back to whatever the client has.
 */
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const NAVY = '#1e3a5f';
const INK = '#0f172a';
const BODY_TEXT = '#334155';
const MUTED = '#64748b';
const HAIRLINE = '#e2e8f0';
const WASH = '#f8fafc';

/** Outlook ignores linear-gradient and falls back to the solid background-color. */
const ORANGE_GRADIENT =
  'background-color:#f97316;background-image:linear-gradient(to right,#f97316,#f59e0b);';

const REQUIRED_MAX_LENGTHS = { name: 100, email: 254, message: 5000 };
const PHONE_MAX_LENGTH = 40;
const COMPANY_MAX_LENGTH = 150;
const MAX_QUANTITY = 999;

type QuoteDetails = {
  productName: string;
  company: string;
  quantity: number;
  /** ISO date (YYYY-MM-DD), empty when the customer gave no preferred delivery date. */
  deliveryDate: string;
};

type ContactPayload = {
  name: string;
  email: string;
  phone: string;
  message: string;
  /** Present only for product quote requests; plain contact messages leave it out. */
  quote?: QuoteDetails;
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

function isValidPhone(value: string): boolean {
  return /^[+()\d\s-]{6,}$/.test(value);
}

/** ISO date (YYYY-MM-DD) as "15. 11. 2026". */
function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day}. ${month}. ${year}`;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function validateQuote(raw: Record<string, unknown>): { ok: true; value: QuoteDetails } | { ok: false; error: string } {
  const product = products.find((item) => item.id === raw.product);
  if (!product) return { ok: false, error: 'Neznámý produkt.' };

  const company = typeof raw.company === 'string' ? raw.company.trim() : '';
  if (company.length > COMPANY_MAX_LENGTH) return { ok: false, error: 'Název firmy je příliš dlouhý.' };

  const quantity = typeof raw.quantity === 'number' ? raw.quantity : Number(raw.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return { ok: false, error: `Zadejte prosím počet kusů od 1 do ${MAX_QUANTITY}.` };
  }

  const deliveryDate = typeof raw.deliveryDate === 'string' ? raw.deliveryDate.trim() : '';
  if (deliveryDate) {
    if (!isValidIsoDate(deliveryDate)) return { ok: false, error: 'Zadejte prosím platné datum dodání.' };
    if (deliveryDate < new Date().toISOString().slice(0, 10)) {
      return { ok: false, error: 'Požadovaný termín dodání nemůže být v minulosti.' };
    }
  }

  return { ok: true, value: { productName: product.name, company, quantity, deliveryDate } };
}

function validate(data: unknown): { ok: true; value: ContactPayload } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'Neplatný formát požadavku.' };
  }

  const raw = data as Record<string, unknown>;
  const isQuote = raw.product !== undefined;
  const fields: ContactPayload = {
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    phone: typeof raw.phone === 'string' ? raw.phone.trim() : '',
    message: typeof raw.message === 'string' ? raw.message.trim() : '',
  };

  if (raw.gdpr !== true) {
    return { ok: false, error: 'Je nutné potvrdit souhlas se zpracováním osobních údajů.' };
  }

  // The note on a quote request is optional; a contact message is not.
  const required = isQuote
    ? (['name', 'email'] as const)
    : (['name', 'email', 'message'] as const);
  for (const key of required) {
    if (!fields[key]) {
      return {
        ok: false,
        error: isQuote ? 'Vyplňte prosím jméno a e-mail.' : 'Vyplňte prosím jméno, e-mail a popis projektu.',
      };
    }
  }
  for (const [key, limit] of Object.entries(REQUIRED_MAX_LENGTHS) as [keyof typeof REQUIRED_MAX_LENGTHS, number][]) {
    if (fields[key].length > limit) return { ok: false, error: 'Některé pole je příliš dlouhé.' };
  }

  if (!isValidEmail(fields.email)) {
    return { ok: false, error: 'Zadejte prosím platnou e-mailovou adresu.' };
  }

  if (fields.phone) {
    if (fields.phone.length > PHONE_MAX_LENGTH) return { ok: false, error: 'Telefonní číslo je příliš dlouhé.' };
    if (!isValidPhone(fields.phone)) return { ok: false, error: 'Zadejte prosím platné telefonní číslo.' };
  }

  if (isQuote) {
    const quote = validateQuote(raw);
    if (!quote.ok) return quote;
    fields.quote = quote.value;
  }

  return { ok: true, value: fields };
}

const TURNSTILE_VERIFY_ENDPOINT = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Verifies the Cloudflare Turnstile token server-side. Returns false on any failure. */
async function verifyTurnstile(secret: string, token: string, ip?: string): Promise<boolean> {
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.append('remoteip', ip);
  try {
    const response = await fetch(TURNSTILE_VERIFY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error('Turnstile verification failed:', error);
    return false;
  }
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

/** Wraps content in the branded shell: navy header, orange rule, card, footer. */
function emailLayout({
  preheader,
  heading,
  content,
}: {
  preheader: string;
  heading: string;
  content: string;
}): string {
  return `<!DOCTYPE html>
<html lang="cs" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#f1f5f9;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f1f5f9;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:100%;background-color:#ffffff;border:1px solid ${HAIRLINE};border-radius:16px;overflow:hidden;">
  <tr><td align="center" style="background-color:${NAVY};padding:28px 24px;">
    <img src="${LOGO_URL}" width="220" alt="BRUTECH" style="display:block;border:0;outline:none;text-decoration:none;width:220px;max-width:220px;height:auto;">
  </td></tr>
  <tr><td style="height:4px;line-height:4px;font-size:0;${ORANGE_GRADIENT}">&nbsp;</td></tr>
  <tr><td style="padding:32px 32px 0;">
    <h1 style="margin:0;font-family:${FONT};font-size:22px;line-height:1.35;font-weight:700;color:${INK};">${escapeHtml(heading)}</h1>
  </td></tr>
  <tr><td style="padding:20px 32px 32px;font-family:${FONT};font-size:15px;line-height:1.7;color:${BODY_TEXT};">${content}</td></tr>
  <tr><td style="background-color:${WASH};border-top:1px solid ${HAIRLINE};padding:20px 32px;font-family:${FONT};font-size:12px;line-height:1.7;color:${MUTED};">
    <strong style="color:${INK};">BRUTECH – ${TO_NAME}</strong><br>
    ${ADDRESS} · IČO: 05997194 · DIČ: CZ8802073830<br>
    Tel.: ${PHONE} · <a href="mailto:${TO_EMAIL}" style="color:${MUTED};text-decoration:underline;">${TO_EMAIL}</a> · <a href="${SITE_URL}" style="color:${MUTED};text-decoration:underline;">bru-tech.cz</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Label above value, matching the uppercase field labels on the site. */
function field(label: string, valueHtml: string): string {
  return `<div style="padding-bottom:16px;">
  <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;font-weight:600;color:${MUTED};padding-bottom:3px;">${escapeHtml(label)}</div>
  <div style="font-size:15px;font-weight:600;color:${INK};">${valueHtml}</div>
</div>`;
}

/** Free-text block: washed panel with the orange rule from the site's accents. */
function messagePanel(label: string, message: string): string {
  return `<div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;font-weight:600;color:${MUTED};padding-bottom:6px;">${escapeHtml(label)}</div>
<div style="background-color:${WASH};border-left:3px solid #f97316;border-radius:0 8px 8px 0;padding:16px 18px;font-size:15px;line-height:1.7;color:${BODY_TEXT};">${escapeHtml(message).replace(/\n/g, '<br>')}</div>`;
}

/** Bulletproof-ish button: the <a> carries the padding so Outlook still fills it. */
function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 4px;">
  <tr><td align="center" style="${ORANGE_GRADIENT}border-radius:12px;">
    <a href="${href}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(label)}</a>
  </td></tr>
</table>`;
}

/** Order, product and delivery details of a quote request, as label/value pairs. */
function quoteRows(quote: QuoteDetails): [string, string][] {
  return [
    ['Produkt', quote.productName],
    ['Počet kusů', String(quote.quantity)],
    ...(quote.deliveryDate ? [['Požadovaný termín dodání', formatDate(quote.deliveryDate)] as [string, string]] : []),
  ];
}

export function notificationEmail({ name, email, phone, message, quote }: ContactPayload) {
  const heading = quote ? `Nová poptávka produktu ${quote.productName}` : 'Nová poptávka z webu';
  const messageLabel = quote ? 'Konfigurace a poznámky' : 'Popis projektu';
  return {
    sender: { name: `${FROM_NAME} web`, email: FROM_EMAIL },
    to: [{ email: TO_EMAIL, name: TO_NAME }],
    // Lets Vojtěch hit reply and reach the customer, while the envelope stays on our domain.
    replyTo: { email, name },
    subject: `${heading} – ${name}`,
    textContent: [
      ...(quote ? [...quoteRows(quote).map(([label, value]) => `${label}: ${value}`), ''] : []),
      `Jméno: ${name}`,
      ...(quote?.company ? [`Firma: ${quote.company}`] : []),
      `E-mail: ${email}`,
      ...(phone ? [`Telefon: ${phone}`] : []),
      ...(message ? ['', ...(quote ? [`${messageLabel}:`] : []), message] : []),
    ].join('\n'),
    htmlContent: emailLayout({
      preheader: `${heading} od ${name}`,
      heading,
      content: `${quote ? quoteRows(quote).map(([label, value]) => field(label, escapeHtml(value))).join('\n') : ''}
${field('Jméno a příjmení', escapeHtml(name))}
${quote?.company ? field('Firma', escapeHtml(quote.company)) : ''}
${field('E-mail', `<a href="mailto:${escapeHtml(email)}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(email)}</a>`)}
${phone ? field('Telefon', `<a href="tel:${escapeHtml(phone.replace(/\s/g, ''))}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(phone)}</a>`) : ''}
${message ? messagePanel(messageLabel, message) : ''}
${button(`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Re: Vaše poptávka')}`, 'Odpovědět zákazníkovi')}`,
    }),
  };
}

export function autoreplyEmail({ name, email, message, quote }: ContactPayload) {
  const heading = quote ? `Děkujeme za poptávku produktu ${quote.productName}` : 'Děkujeme za vaši poptávku';
  const summaryLabel = quote ? 'Konfigurace a poznámky' : 'Popis projektu';
  return {
    sender: { name: FROM_NAME, email: FROM_EMAIL },
    to: [{ email, name }],
    replyTo: { email: TO_EMAIL, name: TO_NAME },
    subject: quote ? `Potvrzení poptávky ${quote.productName} – BRUTECH` : 'Potvrzení poptávky – BRUTECH',
    textContent: [
      // Nominative after an address reads wrong in Czech and the vocative cannot
      // be derived reliably from an arbitrary name, so the greeting omits it.
      'Dobrý den,',
      '',
      'vaši poptávku jsme přijali a ozveme se vám nejpozději do dvou pracovních dnů.',
      '',
      'Souhrn vaší poptávky:',
      ...(quote ? quoteRows(quote).map(([label, value]) => `${label}: ${value}`) : []),
      ...(message ? [message] : []),
      '',
      'S pozdravem',
      'Vojtěch Brůna, BRUTECH',
      'Libecina 29, 566 01 Vysoké Mýto',
      'Tel.: +420 776 023 295',
      '',
      'Tato zpráva byla vygenerována automaticky, neodpovídejte na ni prosím přímo –',
      `odpověď směřujte na ${TO_EMAIL}.`,
    ].join('\n'),
    htmlContent: emailLayout({
      preheader: 'Vaši poptávku jsme přijali, ozveme se do dvou pracovních dnů.',
      heading,
      content: `<p style="margin:0 0 16px;">Dobrý den,</p>
<p style="margin:0 0 24px;">vaši poptávku jsme přijali a ozveme se vám nejpozději <strong style="color:${INK};">do dvou pracovních dnů</strong>.</p>
${quote ? quoteRows(quote).map(([label, value]) => field(label, escapeHtml(value))).join('\n') : ''}
${message ? messagePanel(summaryLabel, message) : ''}
<p style="margin:24px 0 0;">Máte-li mezitím doplňující informace, stačí na tento e-mail odpovědět — odpověď přijde přímo Vojtěchovi.</p>
${button(`tel:${PHONE.replace(/\s/g, '')}`, `Zavolat: ${PHONE}`)}
<p style="margin:24px 0 0;">S pozdravem<br><strong style="color:${INK};">${TO_NAME}</strong>, BRUTECH</p>
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ${HAIRLINE};font-size:12px;color:${MUTED};">Tato zpráva byla vygenerována automaticky na základě formuláře na <a href="${SITE_URL}" style="color:${MUTED};text-decoration:underline;">bru-tech.cz</a>. Odpověď na ni míří na ${TO_EMAIL}.</p>`,
    }),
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

  // Bot traps: a filled honeypot or a near-instant submit is silently accepted
  // (200 so the bot does not retry) but nothing is sent.
  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const honeypot = typeof raw.website === 'string' ? raw.website.trim() : '';
  const elapsedMs = typeof raw.elapsedMs === 'number' ? raw.elapsedMs : 0;
  if (honeypot !== '' || elapsedMs < MIN_ELAPSED_MS) {
    return json({ ok: true }, 200);
  }

  // Cloudflare Turnstile – ověřujeme jen když je nastavený secret, aby formulář
  // fungoval i před dokončením konfigurace (spoléhá pak na honeypot + časový limit).
  const turnstileSecret =
    locals.runtime?.env?.TURNSTILE_SECRET_KEY ?? import.meta.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    const token = typeof raw.turnstileToken === 'string' ? raw.turnstileToken : '';
    const ip = request.headers.get('CF-Connecting-IP') ?? undefined;
    if (!token || !(await verifyTurnstile(turnstileSecret, token, ip))) {
      return json(
        { error: 'Ověření proti robotům selhalo. Načtěte prosím stránku a zkuste to znovu.' },
        400,
      );
    }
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
