# BRUTECH — web

Marketing website for **BRUTECH – Vojtěch Brůna**, a welding and locksmith workshop in
Vysoké Mýto, Czech Republic (TIG/MIG welding, metal structures, engineering design).

Single-page Czech-language site with a working contact form that emails enquiries
straight to the owner. Content is in Czech; this document is for developers.

## Tech stack

| Layer      | Choice                                                   |
| ---------- | -------------------------------------------------------- |
| Framework  | [Astro](https://astro.build) 5 (mostly static, one API route) |
| Styling    | [Tailwind CSS](https://tailwindcss.com) 4 (via Vite plugin, no `tailwind.config`) |
| Language   | TypeScript (strict)                                      |
| Hosting    | Cloudflare Workers (`@astrojs/cloudflare` adapter)       |
| Email      | [Brevo](https://www.brevo.com) transactional HTTP API    |
| E2E tests  | Playwright                                               |

## Prerequisites

- **Node.js 24** (matches CI; anything ≥ 20 will likely work)
- npm
- A Cloudflare account (for deploying)
- A Brevo account (for the contact form)

## Quick start

```sh
npm install
cp .dev.vars.example .dev.vars   # then paste a real Brevo key into it
npm run dev                      # http://localhost:4321
```

The site renders fine without a Brevo key — only the contact form will fail
(it returns HTTP 500 and shows an error message).

## Configuration & secrets

The one **required** application secret is the Brevo API key. Cloudflare Turnstile
adds an **optional** second secret for bot protection. Everything else
(sender/recipient addresses) is a constant in `src/pages/api/contact.ts`.

Secrets are **never committed**. `.gitignore` excludes `.dev.vars*`; only the
placeholder `.dev.vars.example` is tracked. The Turnstile **site** key is public
(baked into the page), not a secret.

| Name                   | Used by                   | Local (`.dev.vars`) | Production                                |
| ---------------------- | ------------------------- | ------------------- | ----------------------------------------- |
| `BREVO_API_KEY`        | contact form              | required            | `wrangler secret put BREVO_API_KEY`        |
| `TURNSTILE_SECRET_KEY` | contact form (bot check)  | optional            | `wrangler secret put TURNSTILE_SECRET_KEY` |

### 1. Brevo API key — required for the contact form

1. Create a free account at **<https://app.brevo.com>** (free tier: 300 emails/day).
   Brevo is EU-based (France), which keeps the personal data from the form inside the EU.
2. Go to **SMTP & API → API Keys → Generate a new API key**.
3. Copy the key (it starts with `xkeysib-`). It is shown **only once**.
4. Local development — put it in `.dev.vars` (gitignored):

   ```sh
   BREVO_API_KEY="xkeysib-..."
   ```

5. Production — store it as a Worker secret (encrypted at rest, not in the repo):

   ```sh
   npx wrangler secret put BREVO_API_KEY
   ```

### 2. Verify the sending domain — required, or mail lands in spam

The form sends **from `noreply@bru-tech.cz`**. Mail from an unverified domain is
rejected or spam-foldered by Seznam and Gmail — the recipients that actually matter
here. This step is not optional.

1. In Brevo: **Senders, Domains & Dedicated IPs → Domains → Add a domain** →
   `bru-tech.cz`.
2. Brevo prints DKIM/SPF (and optionally DMARC) records. Add them at whoever hosts
   DNS for `bru-tech.cz`.
3. Wait for Brevo to show the domain as **Authenticated** before relying on the form.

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

`BREVO_API_KEY` is set on the Worker itself (`wrangler secret put`), not in Git or
in GitHub, and is read at runtime.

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
    │   └── robots.txt.ts
    ├── styles/global.css          # @font-face, Tailwind theme tokens, CSS vars
    └── env.d.ts                   # types for the Worker env (Brevo + Turnstile keys)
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

## Adding a product

1. Add the photos to `src/assets/products/<slug>/` (Astro resizes them to WebP at build time).
2. Add an object to `src/data/products.json`. One entry feeds the homepage card
   (`Products.astro`), the detail page `/produkty/<slug>/`, its `Product` / `FAQPage`
   JSON-LD, the quote form's product whitelist and `llms.txt`; the sitemap picks the
   page up automatically.
3. Map the product's photos in `Products.astro` (`images`) and `produkty/[slug].astro`
   (`functionImages`, `gallery`); those files import images statically.

## How the contact form works

1. `Contact.astro` POSTs the form as JSON to `/api/contact`.
2. `src/pages/api/contact.ts` (server-rendered, `prerender = false`) runs the bot
   checks (see below), then validates the payload — name/email/message present, valid
   email, optional phone format, GDPR consent ticked, length limits — and returns Czech
   error messages on failure. The same rules run client-side in `Contact.astro` with
   inline errors (`novalidate`, so no native HTML5 bubbles).
3. It then calls the Brevo API twice:
   - **Notification** → `vojtech.bruna@bru-tech.cz`, `Reply-To` = the visitor, so
     hitting reply answers the customer directly.
   - **Confirmation** → the visitor, `Reply-To` = Vojtěch.
4. If the notification fails the request returns 502. If only the confirmation
   fails, the request still succeeds — the enquiry already reached Vojtěch, so
   telling the visitor it was lost would be wrong.

The product page's quote form (`ProductQuoteForm.astro`) posts to the same endpoint with
an extra `product` id (must exist in `products.json`), `quantity` (1–999), optional
`company` and optional `deliveryDate` (ISO date, not in the past). With `product` set the
note becomes optional and both emails carry the product, quantity and delivery date.

All user input is HTML-escaped before being embedded in the HTML email body.

Sender and recipient are constants at the top of `src/pages/api/contact.ts`.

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

Remember that `BREVO_API_KEY` is a Worker secret, not part of the build — a fresh
Worker will deploy fine and the contact form will return 500 until the secret is set.

## Notes & known TODOs

- **Spam protection is layered, but keyless by default.** `/api/contact` uses a
  honeypot + a time-to-submit check with no config, and adds Cloudflare Turnstile once
  `TURNSTILE_SECRET_KEY` is set (see [Configuration](#3-cloudflare-turnstile--optional-bot-protection)).
  There is still no per-IP rate limiting, so a determined bot with a solved token could
  chip away at the 300/day Brevo quota.
- **Images are not optimised at runtime.** The Cloudflare adapter can't run `sharp`, so
  only prerendered pages get build-time optimisation (the build warns about this).
