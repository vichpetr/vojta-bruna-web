// Cloudflare Turnstile site key – VEŘEJNÝ klíč, klidně v repu (stejně je vidět v HTML).
// Zapéká se do statické stránky při buildu, takže musí být znám v době buildu:
// buď zde natvrdo, nebo přes build variable PUBLIC_TURNSTILE_SITE_KEY
// (NE runtime „Variables and secrets" Workeru – ty se do buildu nedostanou).
// Secret ke klíči je TURNSTILE_SECRET_KEY (runtime secret), ověřuje se v api/contact.ts.
export const TURNSTILE_SITE_KEY: string =
  import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '0x4AAAAAAD3MOJDxVNkiruk0';
