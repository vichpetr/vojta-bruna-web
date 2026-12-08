/**
 * Bezpečnostní hlavičky veřejného webu. Statické soubory je dostávají z
 * public/_headers; odpovědi vykreslené Workerem (např. úvodní stránka) se přes
 * _headers neprochází, proto je doplňuje middleware ze stejného seznamu.
 * Test v tests-unit hlídá, aby oba zdroje zůstaly shodné.
 */
export const SECURITY_HEADERS: Record<string, string> = {
	'Strict-Transport-Security': 'max-age=86400',
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'DENY',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
	'Content-Security-Policy-Report-Only':
		"default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

/** Doplní chybějící bezpečnostní hlavičky; již nastavené (např. u administrace) nepřepisuje. */
export function withSecurityHeaders(res: Response): Response {
	const missing = Object.keys(SECURITY_HEADERS).filter((name) => !res.headers.has(name));
	if (missing.length === 0) return res;
	const out = new Response(res.body, res);
	for (const name of missing) out.headers.set(name, SECURITY_HEADERS[name]);
	return out;
}
