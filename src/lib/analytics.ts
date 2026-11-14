type Gtag = (...args: unknown[]) => void;
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  [key: `ga-disable-${string}`]: boolean;
};

const consentKey = 'brutech-analytics-v2';
const consentLifetime = 180 * 24 * 60 * 60 * 1000;
let measurementId = '';
let enabled = false;
let started = false;

export function readConsent(): 'granted' | 'denied' | null {
  try {
    const stored = JSON.parse(localStorage.getItem(consentKey) ?? 'null');
    return stored && Date.now() - stored.time < consentLifetime && stored.time <= Date.now()
      && ['granted', 'denied'].includes(stored.value) ? stored.value : null;
  } catch {
    return null;
  }
}

export function analyticsLocation(href: string): string {
  const url = new URL(href);
  const clean = new URL(url.pathname, url.origin);
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term']) {
    const value = url.searchParams.get(key);
    if (value && /^[a-zA-Z0-9_.~-]{1,100}$/.test(value)) clean.searchParams.set(key, value);
  }
  return clean.href;
}

export function trackLead(form: 'contact' | 'product_quote' | 'configurator'): void {
  send('generate_lead', { form_name: form });
}

function send(name: string, params: Record<string, string>): void {
  if (!enabled || readConsent() !== 'granted') return;
  (window as unknown as AnalyticsWindow).gtag?.('event', name, params);
}

function clearAnalyticsCookies(): void {
  const host = location.hostname.split('.');
  const domains = ['', ...host.map((_, index) => host.slice(index).join('.'))];
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.trim().split('=')[0];
    if (name !== '_ga' && !name.startsWith('_ga_') && name !== '_gid' && !name.startsWith('_gat')) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ''}; SameSite=Lax`;
    }
  }
}

export function initializeAnalytics(id: string): void {
  if (!/^G-[A-Z0-9]+$/.test(id) || measurementId || /^\/(admin|nabidka)(\/|$)/.test(location.pathname)) return;
  measurementId = id;
  const win = window as unknown as AnalyticsWindow;
  const banner = document.querySelector<HTMLElement>('[data-analytics-banner]');
  const settings = document.querySelector<HTMLButtonElement>('[data-analytics-settings]');
  if (settings) settings.hidden = false;
  const apply = (granted: boolean) => {
    enabled = granted;
    document.dispatchEvent(new Event('brutech:analytics-consent'));
    win[`ga-disable-${id}`] = !granted;
    if (!granted) {
      clearAnalyticsCookies();
      return;
    }
    if (started) return;
    started = true;
    win.dataLayer = win.dataLayer || [];
    win.gtag = function () { win.dataLayer!.push(arguments); };
    win.gtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied',
    });
    win.gtag('consent', 'update', { analytics_storage: 'granted' });
    win.gtag('js', new Date());
    win.gtag('config', id, {
      send_page_view: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 60 * 60 * 24 * 180,
      page_location: analyticsLocation(location.href),
      page_referrer: document.referrer ? new URL(document.referrer).origin + '/' : '',
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
  };
  const choose = (value: 'granted' | 'denied') => {
    const hadStarted = started;
    try {
      localStorage.setItem(consentKey, JSON.stringify({ value, time: Date.now() }));
    } catch {
      apply(false);
      if (banner) banner.hidden = true;
      return;
    }
    apply(value === 'granted');
    if (banner) banner.hidden = true;
    settings?.focus({ preventScroll: true });
    if (hadStarted && value === 'denied') location.reload();
  };
  banner?.querySelector('[data-analytics-accept]')?.addEventListener('click', () => choose('granted'));
  banner?.querySelector('[data-analytics-reject]')?.addEventListener('click', () => choose('denied'));
  settings?.addEventListener('click', () => {
    if (banner) banner.hidden = false;
    banner?.querySelector<HTMLButtonElement>('button')?.focus();
  });
  const consent = readConsent();
  apply(consent === 'granted');
  if (banner) banner.hidden = consent !== null;
  window.addEventListener('storage', (event) => {
    if (event.key === consentKey || event.key === null) {
      apply(false);
      location.reload();
    }
  });
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    const href = link?.getAttribute('href') ?? '';
    if (href.startsWith('tel:')) send('contact_click', { contact_method: 'phone' });
    if (href.startsWith('mailto:')) send('contact_click', { contact_method: 'email' });
  });
}
