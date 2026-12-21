# BRUTECH — web

Marketing website for **BRUTECH – Vojtěch Brůna**, a welding and locksmith workshop in
Vysoké Mýto, Czech Republic (TIG/MIG welding, metal structures, engineering design).

Single-page Czech-language site with a working contact form that emails enquiries
to `info@bru-tech.cz`. Content is in Czech; this document is for developers.

## Tech stack

| Layer      | Choice                                                   |
| ---------- | -------------------------------------------------------- |
| Framework  | [Astro](https://astro.build) 5 (mostly static, one API route) |
| Styling    | [Tailwind CSS](https://tailwindcss.com) 4 (via Vite plugin, no `tailwind.config`) |
| Language   | TypeScript (strict)                                      |
| Hosting    | Cloudflare Workers (`@astrojs/cloudflare` adapter)       |
| Email      | SMTP of the `noreply@bru-tech.cz` mailbox on Seznam Email Profi ([worker-mailer](https://www.npmjs.com/package/worker-mailer)), no third-party service |
| E2E tests  | Playwright                                               |

## Prerequisites

- **Node.js 24** (matches CI; anything ≥ 20 will likely work)
- npm
- A Cloudflare account (for deploying)
- The password of the `noreply@bru-tech.cz` mailbox (for the contact form)

## Quick start

```sh
npm install
cp .dev.vars.example .dev.vars   # then fill in SMTP_PASSWORD
npm run dev                      # http://localhost:4321
```

The site renders fine without the SMTP password — only the contact form will fail
(it returns HTTP 500 and shows an error message).

## Configuration & secrets

The one **required** application secret is the SMTP password of the sending mailbox.
Cloudflare Turnstile adds an **optional** second secret for bot protection. SMTP host,
port and user are non-secret `vars` in `wrangler.jsonc`; the recipient (`info@bru-tech.cz`)
is a constant in `src/pages/api/contact.ts`.

Secrets are **never committed**. `.gitignore` excludes `.dev.vars*`; only the
placeholder `.dev.vars.example` is tracked. The Turnstile **site** key is public
(baked into the page), not a secret.

| Name                   | Used by                   | Local (`.dev.vars`) | Production                                |
| ---------------------- | ------------------------- | ------------------- | ----------------------------------------- |
| `SMTP_PASSWORD`        | contact form              | required            | `wrangler secret put SMTP_PASSWORD`        |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` | contact form | optional (defaults) | `vars` in `wrangler.jsonc`        |
| `TURNSTILE_SECRET_KEY` | contact form (bot check)  | optional            | `wrangler secret put TURNSTILE_SECRET_KEY` |

### 1. Sending mailbox — required for the contact form

E-mail goes out the same way as on izodiamant.cz and freedepot.cz: straight through
SMTP of a Seznam Email Profi mailbox, no Brevo or other third party. The domain's MX and
SPF (`include:spf.seznam.cz`) already point to Seznam, so no extra DNS is needed.

1. In the Seznam Email Profi admin make sure the mailbox **`noreply@bru-tech.cz`**
   exists (Seznam only sends as the logged-in mailbox, so the From address is always
   `SMTP_USER`). With two-factor login use an app password.
2. Store its password as a Worker secret:

   ```sh
   npx wrangler secret put SMTP_PASSWORD
   ```

3. Defaults: `smtp.seznam.cz`, port 465 (TLS; 587 = STARTTLS also works).

### 3. Cloudflare Turnstile — optional bot protection

The contact form ships with two zero-config bot defences: a hidden **honeypot**
field and a **minimum time-to-submit** check. For a stronger, still
privacy-friendly layer, wire up **Cloudflare Turnstile**:

1. In the Cloudflare dashboard: **Turnstile → Add widget**, hostname `bru-tech.cz`.
   You get a **Site Key** (public) and a **Secret Key** (private).
2. **Site Key** (public) — it is baked into the static page **at build time**, so it
   lives in the code: the `TURNSTILE_SITE_KEY` constant in `src/lib/turnstile.ts` (shared by both forms).
   It is safe to commit (it is visible in the page HTML anyway). If you would rather not
   hard-code it, set `PUBLIC_TURNSTILE_SITE_KEY` as a **Build variable** (Workers Builds →
   Settings → Build) — **not** in the Worker's runtime *Variables and secrets*, which the
   build never sees, so the page would silently fall back to the test key.
3. **Secret Key** (private, verified at runtime):

   ```sh
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```

The server verifies Turnstile **only when `TURNSTILE_SECRET_KEY` is set** — until
then the form keeps working on the honeypot + timing checks alone, so a half-finished
setup never breaks the form. The code ships with Cloudflare's
[test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) as
a fallback, so the widget renders and passes in local dev with no setup (you'll see a
"testing only" note under it — that disappears once the real keys are in place).

### 4. Cloudflare — for deploying

Deploys are handled by **Cloudflare's own Git integration** (Workers Builds),
configured in the Cloudflare dashboard — there is no CI config in this repo and no
GitHub secrets are needed. See [Deployment](#deployment).

`SMTP_PASSWORD` is set on the Worker itself (`wrangler secret put`), not in Git or
in GitHub, and is read at runtime.

## Administration (`/admin`)

Internal admin for pricing, CRM and quotes, served by the same Worker. Everything under
`/admin` and `/api/admin` is server-rendered, `noindex`, disallowed in `robots.txt`, kept out
of the sitemap and protected by `src/middleware.ts` (session check + same-origin check on
every non-GET request). The public site does not depend on it: without the `DB` binding or
the login secrets only `/admin` stops working.

| Piece | Where |
| ----- | ----- |
| Database | Cloudflare D1 `brutech-crm`, binding `DB`, migrations in `migrations/` |
| Login | „Přihlášení přes Seznam“ (OAuth 2.0 + PKCE, scope `identity`), `src/lib/admin/auth.ts` |
| Who may log in | e-mails on `ADMIN_DOMAIN` (bru-tech.cz) that are active in `admin_users`; `ADMIN_EMAILS` (var) are always allowed and seeded on first login |
| Pricing logic | `src/lib/pricing.ts` — one source of truth for the calculator, price list and quotes (unit tests: `npm run test:unit`) |
| Product settings | `/admin/produkty`, stored as JSON in `settings` (`key = 'pricing'`) with history in `settings_history` |

### Admin pages

| Page | Purpose |
| ---- | ------- |
| `/admin` | Overview: new inquiries, overdue reminders, open quotes, results by source |
| `/admin/poptavky` | Inquiries with statuses, notes, reminders, timeline; manual entry for phone/e-mail inquiries |
| `/admin/zakaznici` | Customers (company by IČO with ARES lookup, person by e-mail/phone); possible duplicates are shown, never merged automatically |
| `/admin/nabidky` | Quotes created from the calculator (prices frozen at creation), print/PDF view, e-mail with a public link |
| `/admin/zdroje` | Traffic sources and tracking links `/go/<slug>` (redirect adds `src` + UTM, counts clicks per day, no cookies) |
| `/admin/kalkulace`, `/admin/produkty`, `/admin/uzivatele` | Calculator and price list, product settings, users |
| `/nabidka/<token>` | Public quote for the customer (noindex), who can accept it online |

### Setting up the Seznam login (one-off)

1. Go to <https://vyvojari.seznam.cz/oauth/admin>, add a service (e.g. *BRUTECH administrace*) with the
   redirect URL `https://bru-tech.cz/admin/auth/callback` (add `http://localhost:4321/admin/auth/callback` for local tests if needed).
2. Store the credentials and a random session key as Worker secrets:

   ```sh
   npx wrangler secret put SEZNAM_CLIENT_ID
   npx wrangler secret put SEZNAM_CLIENT_SECRET
   openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET
   ```

3. `ADMIN_EMAILS` in `wrangler.jsonc` lists the first administrators. Further users are added in `/admin/uzivatele`.

The login page shows which of these pieces are still missing.

### Database migrations

```sh
npm run db:migrate:local    # local D1 for wrangler dev
npm run db:migrate:remote   # production D1 (run before deploying code that needs a new migration)
```

### Local development of the admin

Put `SESSION_SECRET` and `DEV_AUTH_EMAIL="info@bru-tech.cz"` into `.dev.vars`, run `npm run db:migrate:local`,
`npm run build` and `npx wrangler dev --config dist/server/wrangler.json --persist-to .wrangler/state`.
The login page then offers a local sign-in button (only on `localhost`/`127.0.0.1`; `DEV_AUTH_EMAIL` must never be set in production).

## Commands

Run from the project root:

| Command                            | Action                                                |
| ---------------------------------- | ----------------------------------------------------- |
| `npm install`                      | Install dependencies                                  |
| `npm run dev`                      | Dev server at `localhost:4321` (reads `.dev.vars`)     |
| `npm run build`                    | Build to `./dist/`                                     |
| `npm run preview`                  | Build, then serve the real Worker locally via Wrangler |
| `npm run deploy`                   | Build and deploy to Cloudflare manually                |
| `npm run cf-typegen`               | Regenerate Cloudflare binding types                    |
| `npx astro check`                  | Typecheck                                              |
| `npx playwright test`              | Run E2E tests (starts the dev server itself)           |

## Project structure

```text
.
├── astro.config.mjs               # site URL, adapter, Tailwind, sitemap
├── wrangler.jsonc                 # Cloudflare Worker config
├── .dev.vars.example              # template for local secrets
├── public/                        # served as-is (logos, images, fonts, og-image)
├── tests/                         # Playwright E2E
└── src/
    ├── assets/                    # photos optimised at build time (products, projects, ...)
    ├── components/                # Navbar, Hero, Features, Products, MachinePark,
    │                              #   Portfolio, FAQ, Contact, ProductQuoteForm, Footer
    ├── data/                      # site copy as JSON — edit here, not in components
    │   ├── faq.json               #   FAQ (also feeds FAQPage JSON-LD)
    │   ├── machines.json          #   machine park
    │   ├── products.json          #   products (homepage section, detail page, JSON-LD, llms.txt)
    │   ├── projects.json          #   portfolio
    │   └── services.json          #   services
    ├── lib/turnstile.ts           # public Turnstile site key shared by both forms
    ├── layouts/Layout.astro       # <head>, SEO meta, OG tags, JSON-LD schemas
    ├── pages/
    │   ├── index.astro            # the single page — composes all components
    │   ├── api/contact.ts         # POST endpoint: sends the enquiry and quote-request emails
    │   ├── produkty/[slug].astro  # product detail page, one per entry in products.json
    │   ├── llms.txt.ts            # machine-readable site summary for LLMs
    │   ├── .well-known/           # AI catalog and agent skill (see AI agents)
    │   └── robots.txt.ts
    ├── styles/global.css          # @font-face, Tailwind theme tokens, CSS vars
    └── env.d.ts                   # types for the Worker env (SMTP + Turnstile)
```

## Editing content

Most copy lives in `src/data/*.json`, deliberately separated from markup — adding a
project or a machine means adding a JSON object, not touching a component.

`faq.json` is used twice: rendered by `FAQ.astro` **and** serialised into the
`FAQPage` JSON-LD in `Layout.astro`. Edit it once; both update.

Business details (address, IČO, DIČ, phone, email) are duplicated across four files —
keep them in sync:

- `src/components/Contact.astro` — visible contact panel
- `src/components/Footer.astro` — copyright line
- `src/layouts/Layout.astro` — `LocalBusiness` JSON-LD
- `src/pages/llms.txt.ts` — LLM summary

## AI agents

- **Markdown:** `/`, `/sluzby/*` and `/produkty/*` return markdown when the request prefers
  `Accept: text/markdown`; browsers keep getting HTML. `src/worker.ts` picks the version
  (`src/lib/agents/negotiation.ts`), the texts are generated from `src/data` at build time
  (`src/lib/agents/content.ts`), and `/` reuses `llms.txt`. `run_worker_first` in
  `wrangler.jsonc` is needed because the service pages are static files.
- **Discovery:** the homepage sends a `Link` header to `/.well-known/ai-catalog.json` and
  `/llms.txt`. The catalog lists the skill in `/.well-known/agent-skills/`.
- **WebMCP:** `src/scripts/webmcp.ts` registers two read-only tools. The forms are not exposed.
- There is no public API, MCP server or A2A agent, so no API catalog, server card or DNS-AID records.

## Adding a product

1. Add the photos to `src/assets/products/<slug>/` and run
   `node scripts/generate-image-variants.mjs` (see *Images* below).
2. Add an object to `src/data/products.json`. One entry feeds the homepage card
   (`Products.astro`), the detail page `/produkty/<slug>/`, its `Product` / `FAQPage`
   JSON-LD, the quote form's product whitelist and `llms.txt`; the sitemap picks the
   page up automatically.
3. Map the product's photos in `Products.astro` (`images`) and `produkty/[slug].astro`
   (`functionImages`, `gallery`); those files import images statically.

## Images

The homepage and product pages render on demand, where the Cloudflare adapter's
`compile` image service does not resize anything (`/_image` would return the original).
So the resized WebP variants are pre-generated into `public/_varianty/` and committed;
the runtime image service `src/lib/image-service.ts` points `<Image>` / `getImage`
there (JPEG requests still go to the original). After adding or changing any photo in
`src/assets/` or `public/images/hero-welder.jpg`, run
`node scripts/generate-image-variants.mjs` and commit the result —
`tests-unit/image-variants.test.ts` fails otherwise.

## How the contact form works

1. `Contact.astro` POSTs the form as JSON to `/api/contact`.
2. `src/pages/api/contact.ts` (server-rendered, `prerender = false`) runs the bot
   checks (see below), then validates the payload — name/email/message present, valid
   email, optional phone format, GDPR consent ticked, length limits — and returns Czech
   error messages on failure. The same rules run client-side in `Contact.astro` with
   inline errors (`novalidate`, so no native HTML5 bubbles).
3. It then sends two e-mails over SMTP, both **from `noreply@bru-tech.cz`**:
   - **Notification** → `info@bru-tech.cz`, `Reply-To` = the visitor, so
     hitting reply answers the customer directly.
   - **Confirmation** → the visitor, `Reply-To` = `info@bru-tech.cz`.
4. If the notification fails the request returns 502. If only the confirmation
   fails, the request still succeeds — the enquiry already reached info@, so
   telling the visitor it was lost would be wrong.

The product page's quote form (`ProductQuoteForm.astro`) posts to the same endpoint with
an extra `product` id (must exist in `products.json`), `quantity` (1–999), optional
`company` and optional `deliveryDate` (ISO date, not in the past). With `product` set the
note becomes optional and both emails carry the product, quantity and delivery date.

All user input is HTML-escaped before being embedded in the HTML email body.

The recipient is a constant at the top of `src/pages/api/contact.ts`; the sender is `SMTP_USER`.

**Bot protection.** Before anything is sent, `/api/contact` silently drops (returns
200, sends nothing) submissions that fill the hidden honeypot field or arrive sooner
than `MIN_ELAPSED_MS` after the form rendered. When `TURNSTILE_SECRET_KEY` is set it
additionally rejects any request without a valid Cloudflare Turnstile token (see
[Configuration](#3-cloudflare-turnstile--optional-bot-protection)).

## Deployment

Deployment is wired up on the **Cloudflare side** (Workers Builds connected to this
repository), so pushing to the production branch is what ships. There is no workflow
file in this repo to maintain — the build command and branch live in the Cloudflare
dashboard under the Worker's **Settings → Builds**.

To deploy manually from your machine:

```sh
npx wrangler login   # once
npm run deploy       # builds, then wrangler deploy
```

Note that `npm run preview` runs the actual Worker through Wrangler, which is a
closer approximation of production than `npm run dev`.

Remember that `SMTP_PASSWORD` is a Worker secret, not part of the build — a fresh
Worker will deploy fine and the contact form will return 500 until the secret is set.

## Notes & known TODOs

- **Spam protection is layered, but keyless by default.** `/api/contact` uses a
  honeypot + a time-to-submit check with no config, and adds Cloudflare Turnstile once
  `TURNSTILE_SECRET_KEY` is set (see [Configuration](#3-cloudflare-turnstile--optional-bot-protection)).
  There is still no per-IP rate limiting, so a determined bot with a solved token could
  flood info@ and the mailbox's sending limit.
- **Images are not optimised at runtime.** The Cloudflare adapter can't run `sharp`, so
  only prerendered pages get build-time optimisation (the build warns about this).

### Daily CRM reminders and isolated preview

The scheduled Worker sends reminders for open inquiries (`nova`, `kontaktovano`,
`nabidka`) with a reminder due today or earlier. It runs daily at 07:00 UTC
(08:00 Prague in winter, 09:00 in summer). Empty digests are skipped. Each recipient
gets a separate message; successful deliveries are recorded per Prague day.
Failures release the delivery for retry; interrupted runs can retry after a
15 minute lease. SMTP acceptance followed by a process failure may still produce
a duplicate on retry. Up to 100 reminders are included, with a link to the full dashboard.

Before production deployment, apply migration `0002_reminder_deliveries.sql`.
`REMINDER_EMAILS_ENABLED=true` enables sending to `REMINDER_EMAIL_TO` (comma-separated).
SMTP uses the existing `SMTP_PASSWORD` secret. This PR only deploys preview.

The `preview` environment uses Worker `vojta-bruna-web-preview` and a separate
`brutech-crm-preview` database. It has no cron triggers, no email recipients, no
production secrets and no production routes. Its workers.dev URL is public;
admin authentication is still required. OAuth must be configured separately for
this hostname before authenticated browser review. Never copy customer data into preview.

```sh
npx wrangler d1 migrations apply brutech-crm-preview --env preview --remote
npm run build:preview
npx wrangler deploy --env preview
```

### Configurator and web inquiry intake (BT-ADM-17/18/21)

`/konfigurator/` offers weights, colors and ARCAN equipment without public prices.
All public forms save inquiries in CRM before sending mail. Repeated submissions
with the same UUID are idempotent. Mail failures do not discard saved inquiries.
Preview stores synthetic inquiries in its separate D1 database and never sends mail
(`CONTACT_EMAILS_ENABLED=false`). `npm run build:preview` uses Cloudflare's public
Turnstile test sitekey, separately from the production build.

Before merging/deploying to production, apply `0003_web_intake_retention.sql` to
production D1. Preview migrations use the existing command above. New analytics
consent v2 covers consent-based campaign attribution to CRM; inquiries work when
analytics is declined. The daily cron also removes rejected inquiries after
12 months and expires CRM attribution. See [CRM privacy and operations](docs/crm-privacy.md)
for exact retention scope, legal source limitations and mailbox cleanup.

## Zveřejnění nových poptávek (MR 46)

V `/admin/produkty` je samostatný přepínač **Zapnout nový konfigurátor a příjem poptávek do CRM**. Ukládá klíč `public_intake` do D1 `settings` včetně historie a autora. Chybějící, neplatná nebo nedostupná hodnota znamená vypnuto. Každé prostředí má vlastní nastavení. Preview i produkce začínají původní verzí; zapnutí je ruční až po dokončení konfigurace.

Vypnuto: původní formuláře a SMTP příjem bez CRM, žádný odkaz na konfigurátor, `/konfigurator/` přesměruje na kontakt a přímé API podání konfigurátoru vrátí 404. Zapnuto: konfigurátor, CRM intake a souhlasem podmíněná atribuce. Vypnutí zachová existující CRM záznamy. Stránky s formuláři jsou vykreslené za běhu s `Cache-Control: no-store`, aby změna platila bez rebuildu. Ostatní veřejné právní/SEO úpravy MR nejsou přepínačem skryté. Konfigurátor není v sitemapě. Preview nadále neposílá e-maily v obou režimech.
