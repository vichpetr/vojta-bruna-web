import type { APIRoute } from 'astro';
import { env as workerEnv } from 'cloudflare:workers';
import { WorkerMailer, type EmailOptions } from 'worker-mailer';
import products from '../../data/products.json';
import { getDb } from '../../lib/admin/db';
import { publicIntakeEnabled, loadPricing } from '../../lib/admin/settings';
import { saveWebInquiry, type CrmInfo } from '../../lib/admin/intake';
import { defaultPricingConfig, type CalcInput } from '../../lib/pricing';
import { KIND_PRODUCT, parseConfigurator, configuratorSummary } from '../../lib/configurator';

export const prerender = false;

/**
 * E-maily odcházejí bez služby třetí strany – přímo přes SMTP schránky
 * noreply@bru-tech.cz na Seznam Email Profi (stejně jako izodiamant.cz a freedepot.cz).
 * Seznam povolí odeslat jen za přihlášenou schránku, proto je odesílatel vždy SMTP_USER.
 * Host, port a uživatel jsou ve wrangler.jsonc (vars), heslo je secret SMTP_PASSWORD.
 */
const DEFAULT_SMTP_HOST = 'smtp.seznam.cz';
const DEFAULT_SMTP_PORT = 465;
const DEFAULT_FROM_EMAIL = 'noreply@bru-tech.cz';
const FROM_NAME = 'BRUTECH';
/** Kam chodí poptávky z webu a kam míří odpovědi zákazníků na potvrzení. */
const TO_EMAIL = 'info@bru-tech.cz';
const TO_NAME = 'BRUTECH';
const CONTACT_PERSON = 'Vojtěch Brůna';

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
const MAX_ITEMS = 10;

type QuoteItem = {
  quantity: number;
  /** Zvolené možnosti produktu (např. hmotnost, barva) jako dvojice popisek/hodnota. */
  options: [label: string, value: string][];
};

type QuoteDetails = {
  productName: string;
  company: string;
  /** Jedna poptávka může obsahovat více konfigurací produktu. */
  items: QuoteItem[];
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

/** The HTML body is rendered as markup, so every user-supplied value must be escaped. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Jméno a firma jdou do SMTP hlaviček (Subject, Reply-To). Řídicí znaky včetně
 * CR/LF by umožnily vložit vlastní hlavičku, proto je nahradíme mezerou.
 */
function stripControlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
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
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

function validateQuote(raw: Record<string, unknown>): { ok: true; value: QuoteDetails } | { ok: false; error: string } {
  const product = products.find((item) => item.id === raw.product);
  if (!product) return { ok: false, error: 'Neznámý produkt.' };

  if (!Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > MAX_ITEMS) {
    return { ok: false, error: `Zadejte prosím 1 až ${MAX_ITEMS} konfigurací.` };
  }
  const items: QuoteItem[] = [];
  for (const rawItem of raw.items as unknown[]) {
    const item = typeof rawItem === 'object' && rawItem !== null ? (rawItem as Record<string, unknown>) : {};

    const chosen = typeof item.options === 'object' && item.options !== null ? (item.options as Record<string, unknown>) : {};
    const options: QuoteItem['options'] = [];
    for (const option of product.quote.options) {
      const candidate = chosen[option.id];
      const value = typeof candidate === 'string' ? candidate : '';
      const match = option.values.find((entry) => entry.value === value);
      if (!match && (option.required || value)) {
        return { ok: false, error: `Vyberte prosím možnost „${option.label}“.` };
      }
      if (match) options.push([option.label, match.label]);
    }

    const quantity = typeof item.quantity === 'number' ? item.quantity : Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return { ok: false, error: `Zadejte prosím počet kusů od 1 do ${MAX_QUANTITY}.` };
    }
    items.push({ options, quantity });
  }

  const company = typeof raw.company === 'string' ? stripControlChars(raw.company) : '';
  if (company.length > COMPANY_MAX_LENGTH) return { ok: false, error: 'Název firmy je příliš dlouhý.' };

  const deliveryDate = typeof raw.deliveryDate === 'string' ? raw.deliveryDate.trim() : '';
  if (deliveryDate) {
    if (!isValidIsoDate(deliveryDate)) return { ok: false, error: 'Zadejte prosím platné datum dodání.' };
    if (deliveryDate < new Date().toISOString().slice(0, 10)) {
      return { ok: false, error: 'Požadovaný termín dodání nemůže být v minulosti.' };
    }
  }

  return { ok: true, value: { productName: product.name, company, items, deliveryDate } };
}

function validate(data: unknown): { ok: true; value: ContactPayload } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'Neplatný formát požadavku.' };
  }

  const raw = data as Record<string, unknown>;
  const isQuote = raw.product !== undefined;
  const fields: ContactPayload = {
    name: typeof raw.name === 'string' ? stripControlChars(raw.name) : '',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    phone: typeof raw.phone === 'string' ? raw.phone.trim() : '',
    message: typeof raw.message === 'string' ? raw.message.trim() : '',
  };

  if (raw.gdpr !== true) {
    return { ok: false, error: 'Potvrďte prosím seznámení se zásadami ochrany osobních údajů.' };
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

type SmtpConfig = { host: string; port: number; user: string; password: string };

/** Zpráva bez odesílatele – ten je vždy přihlášená SMTP schránka (viz sendMail). */
type OutgoingMail = Omit<EmailOptions, 'from'> & { fromName: string };

/** Seznam SMTP (465 = TLS od začátku, 587 = STARTTLS) přes TCP sockety Workers. */
async function sendMail(smtp: SmtpConfig, { fromName, ...mail }: OutgoingMail): Promise<void> {
  await WorkerMailer.send(
    {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      startTls: smtp.port === 587,
      credentials: { username: smtp.user, password: smtp.password },
      authType: ['plain', 'login'],
      socketTimeoutMs: 10_000,
      responseTimeoutMs: 10_000,
    },
    { ...mail, from: { name: fromName, email: smtp.user } },
  );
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
    <strong style="color:${INK};">BRUTECH – ${CONTACT_PERSON}</strong><br>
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
  const [first] = quote.items;
  const itemRows: [string, string][] =
    quote.items.length === 1
      ? [...first.options, ['Počet kusů', String(first.quantity)]]
      : [
          ...quote.items.map((item, index): [string, string] => [
            `Konfigurace ${index + 1}`,
            [...item.options.map(([, value]) => value), `${item.quantity} ks`].join(', '),
          ]),
          ['Celkem kusů', String(quote.items.reduce((sum, item) => sum + item.quantity, 0))],
        ];
  return [
    ['Produkt', quote.productName],
    ...itemRows,
    ...(quote.deliveryDate ? [['Požadovaný termín dodání', formatDate(quote.deliveryDate)] as [string, string]] : []),
  ];
}

export function notificationEmail({ name, email, phone, message, quote }: ContactPayload, crm?: CrmInfo): OutgoingMail {
  const heading = quote ? `Nová poptávka produktu ${quote.productName}` : 'Nová poptávka z webu';
  const messageLabel = quote ? 'Konfigurace a poznámky' : 'Popis projektu';
  return {
    fromName: `${FROM_NAME} web`,
    to: [{ email: TO_EMAIL, name: TO_NAME }],
    // Odpověď z info@ jde rovnou zákazníkovi, odesílatel ale zůstává noreply@ naší domény.
    reply: { email, name },
    subject: `${heading} – ${name}`,
    text: [
      ...(quote ? [...quoteRows(quote).map(([label, value]) => `${label}: ${value}`), ''] : []),
      `Jméno: ${name}`,
      ...(quote?.company ? [`Firma: ${quote.company}`] : []),
      `E-mail: ${email}`,
      ...(crm ? [`CRM: ${SITE_URL}/admin/poptavky/${crm.id} (${crm.number})`] : []),
      ...(phone ? [`Telefon: ${phone}`] : []),
      ...(message ? ['', ...(quote ? [`${messageLabel}:`] : []), message] : []),
    ].join('\n'),
    html: emailLayout({
      preheader: `${heading} od ${name}`,
      heading,
      content: `${quote ? quoteRows(quote).map(([label, value]) => field(label, escapeHtml(value))).join('\n') : ''}
${field('Jméno a příjmení', escapeHtml(name))}
${quote?.company ? field('Firma', escapeHtml(quote.company)) : ''}
${field('E-mail', `<a href="mailto:${escapeHtml(email)}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(email)}</a>`)}
${phone ? field('Telefon', `<a href="tel:${escapeHtml(phone.replace(/\s/g, ''))}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(phone)}</a>`) : ''}
${message ? messagePanel(messageLabel, message) : ''}
${crm ? field('Poptávka v CRM', `<a href="${SITE_URL}/admin/poptavky/${crm.id}">${escapeHtml(crm.number)}</a>`) : ''}
${button(`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Re: Vaše poptávka')}`, 'Odpovědět zákazníkovi')}`,
    }),
  };
}

export function autoreplyEmail({ name, email, message, quote }: ContactPayload): OutgoingMail {
  const heading = quote ? `Děkujeme za poptávku produktu ${quote.productName}` : 'Děkujeme za vaši poptávku';
  const summaryLabel = quote ? 'Konfigurace a poznámky' : 'Popis projektu';
  return {
    fromName: FROM_NAME,
    to: [{ email, name }],
    reply: { email: TO_EMAIL, name: TO_NAME },
    subject: quote ? `Potvrzení poptávky ${quote.productName} – BRUTECH` : 'Potvrzení poptávky – BRUTECH',
    text: [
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
    html: emailLayout({
      preheader: 'Vaši poptávku jsme přijali, ozveme se do dvou pracovních dnů.',
      heading,
      content: `<p style="margin:0 0 16px;">Dobrý den,</p>
<p style="margin:0 0 24px;">vaši poptávku jsme přijali a ozveme se vám nejpozději <strong style="color:${INK};">do dvou pracovních dnů</strong>.</p>
${quote ? quoteRows(quote).map(([label, value]) => field(label, escapeHtml(value))).join('\n') : ''}
${message ? messagePanel(summaryLabel, message) : ''}
<p style="margin:24px 0 0;">Máte-li mezitím doplňující informace, stačí na tento e-mail odpovědět — odpověď přijde přímo nám na ${TO_EMAIL}.</p>
${button(`tel:${PHONE.replace(/\s/g, '')}`, `Zavolat: ${PHONE}`)}
<p style="margin:24px 0 0;">S pozdravem<br><strong style="color:${INK};">${CONTACT_PERSON}</strong>, BRUTECH</p>
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ${HAIRLINE};font-size:12px;color:${MUTED};">Tato zpráva byla vygenerována automaticky na základě formuláře na <a href="${SITE_URL}" style="color:${MUTED};text-decoration:underline;">bru-tech.cz</a>. Odpověď na ni míří na ${TO_EMAIL}.</p>`,
    }),
  };
}

import { POST as legacyPost } from '../../lib/legacy-contact';

export const POST: APIRoute = async (context) => {
  const { request } = context;
  if (!(await publicIntakeEnabled(getDb()))) {
    const payload = await request.clone().json().catch(() => null);
    if (payload?.configurator !== undefined) return json({ error: 'Konfigurátor není dostupný.' }, 404);
    return legacyPost(context);
  }
  const env: Partial<Env> = workerEnv;
  const smtp: SmtpConfig = {
    host: (env.SMTP_HOST ?? import.meta.env.SMTP_HOST ?? DEFAULT_SMTP_HOST).trim(),
    port: Number(env.SMTP_PORT ?? import.meta.env.SMTP_PORT ?? DEFAULT_SMTP_PORT),
    user: (env.SMTP_USER ?? import.meta.env.SMTP_USER ?? DEFAULT_FROM_EMAIL).trim(),
    password: env.SMTP_PASSWORD ?? import.meta.env.SMTP_PASSWORD ?? '',
  };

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
    env.TURNSTILE_SECRET_KEY ?? import.meta.env.TURNSTILE_SECRET_KEY;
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

  const db = getDb();
  if (!db) return json({ error: 'Příjem poptávek je dočasně nedostupný. Zkuste to prosím později.' }, 503);
  let crm: CrmInfo;
  try {
    const pricing = raw.configurator !== undefined ? (await loadPricing(db)).config : defaultPricingConfig();
    let configured: CalcInput | null = null;
    if (raw.configurator !== undefined) {
      configured = parseConfigurator(raw.configurator, pricing);
      if (!configured || KIND_PRODUCT[configured.product] !== raw.product || !result.value.quote || result.value.quote.items.length !== 1) {
        return json({ error: 'Konfigurace není platná. Zkontrolujte hmotnost, barvu a vybavení nebo obnovte stránku.' }, 400);
      }
      result.value.quote.items[0].options = [['Konfigurace', configuratorSummary(pricing, configured)]];
      const ico = typeof raw.ico === 'string' ? raw.ico.trim() : '';
      if (ico && !/^\d{8}$/.test(ico)) return json({ error: 'IČO musí obsahovat 8 číslic.' }, 400);
      if (ico) result.value.quote.items[0].options.push(['IČO', ico]);
    }
    crm = await saveWebInquiry(db, pricing, result.value, raw, configured);
  } catch (error) {
    console.error('Inquiry persistence failed');
    return json({ error: 'Poptávku se nepodařilo uložit. Zkuste to prosím znovu.' }, 503);
  }
  const preview = env.CONTACT_EMAILS_ENABLED === 'false';
  if (crm.duplicate || preview) return json({ ok: true, preview, confirmationSent: false }, 200);
  const smtpReady = Boolean(smtp.password) && [465, 587].includes(smtp.port);
  if (!smtpReady) {
    await db.prepare(`INSERT INTO inquiry_events (inquiry_id, type, body) VALUES (?, 'email', 'E-mail neodeslán: chybí SMTP konfigurace')`).bind(crm.id).run().catch(() => console.error('Failed to record mail delivery failure'));
    return json({ ok: true, confirmationSent: false }, 200);
  }

  try {
    await sendMail(smtp, notificationEmail(result.value, crm));
  } catch (error) {
    console.error('Notification email failed');
    await db.prepare(`INSERT INTO inquiry_events (inquiry_id, type, body) VALUES (?, 'email', 'Interní e-mail se nepodařilo odeslat; poptávka je uložená')`).bind(crm.id).run().catch(() => console.error('Failed to record mail delivery failure'));
  }

  let confirmationSent = false;
  try {
    await sendMail(smtp, autoreplyEmail(result.value));
    confirmationSent = true;
  } catch (error) {
    console.error('Customer confirmation failed');
  }

  return json({ ok: true, confirmationSent }, 200);
};
