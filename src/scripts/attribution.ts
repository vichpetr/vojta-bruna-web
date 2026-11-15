import { readConsent } from '../lib/analytics';
import { attributionKeys, cleanTouch, sanitizeAttribution, type Attribution } from '../lib/attribution';

const key = 'brutech-attribution-v1';
const lifetime = 30 * 60_000;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

export function readAttribution(): Attribution | null {
  try {
    if (readConsent() !== 'granted') { sessionStorage.removeItem(key); return null; }
    const stored = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (!stored || !Number.isFinite(stored.at) || stored.at > Date.now() || Date.now() - stored.at >= lifetime) {
      sessionStorage.removeItem(key);
      return null;
    }
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => { try { sessionStorage.removeItem(key); } catch {} }, lifetime - (Date.now() - stored.at));
    return sanitizeAttribution(stored, true);
  } catch { return null; }
}

function capture() {
  const previous = readAttribution();
  if (readConsent() !== 'granted') return;
  const url = new URL(location.href);
  const current = cleanTouch(Object.fromEntries(attributionKeys.map((key) => [key, url.searchParams.get(key)])));
  if (!current) return;
  try { sessionStorage.setItem(key, JSON.stringify({ first: previous?.first ?? current, last: current, at: Date.now() })); readAttribution(); } catch {}
}

export function initializeAttribution() {
  if (/^\/(admin|nabidka)(\/|$)/.test(location.pathname)) return;
  if (!document.querySelector('[data-intake-enabled="true"], #konf-form')) return;
  capture();
  document.addEventListener('brutech:analytics-consent', capture);
}
