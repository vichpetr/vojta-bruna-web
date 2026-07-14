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

There is exactly **one application secret**: the Brevo API key. Everything else
(sender/recipient addresses) is a constant in `src/pages/api/contact.ts`.

Secrets are **never committed**. `.gitignore` excludes `.dev.vars*`; only the
placeholder `.dev.vars.example` is tracked.

| Name             | Used by         | Local (`.dev.vars`) | Production                        |
| ---------------- | --------------- | ------------------- | --------------------------------- |
| `BREVO_API_KEY`  | contact form    | ✅                  | `wrangler secret put BREVO_API_KEY` |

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

### 3. Cloudflare — required for deploying

`.github/workflows/deploy.yml` deploys on every push to `main`. It needs two
**GitHub repository secrets** (Settings → Secrets and variables → Actions):

| Secret                 | Where to get it                                                                   |
| ---------------------- | --------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → *Edit Cloudflare Workers* template |
| `CLOUDFLARE_ACCOUNT_ID`| Cloudflare dashboard → Workers & Pages → Account ID (right sidebar)                |

These are for CI only. `BREVO_API_KEY` is **not** a GitHub secret — it lives in
Cloudflare via `wrangler secret put` and is read at runtime.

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
├── .github/workflows/deploy.yml   # auto-deploy to Cloudflare on push to main
├── astro.config.mjs               # site URL, adapter, Tailwind, sitemap
├── wrangler.jsonc                 # Cloudflare Worker config
├── .dev.vars.example              # template for local secrets
├── public/                        # served as-is (logos, images, fonts, og-image)
├── tests/                         # Playwright E2E
└── src/
    ├── components/                # Navbar, Hero, Features, MachinePark,
    │                              #   Portfolio, FAQ, Contact, Footer
    ├── data/                      # site copy as JSON — edit here, not in components
    │   ├── faq.json               #   FAQ (also feeds FAQPage JSON-LD)
    │   ├── machines.json          #   machine park
    │   ├── projects.json          #   portfolio
    │   └── services.json          #   services
    ├── layouts/Layout.astro       # <head>, SEO meta, OG tags, JSON-LD schemas
    ├── pages/
    │   ├── index.astro            # the single page — composes all components
    │   ├── api/contact.ts         # POST endpoint: sends the enquiry emails
    │   ├── llms.txt.ts            # machine-readable site summary for LLMs
    │   └── robots.txt.ts
    ├── styles/global.css          # @font-face, Tailwind theme tokens, CSS vars
    └── env.d.ts                   # types for the Worker env (BREVO_API_KEY)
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

## How the contact form works

1. `Contact.astro` POSTs the form as JSON to `/api/contact`.
2. `src/pages/api/contact.ts` (server-rendered, `prerender = false`) validates the
   payload — all fields present, valid email, GDPR consent ticked, length limits —
   and returns Czech error messages on failure.
3. It then calls the Brevo API twice:
   - **Notification** → `vojtech.bruna@bru-tech.cz`, `Reply-To` = the visitor, so
     hitting reply answers the customer directly.
   - **Confirmation** → the visitor, `Reply-To` = Vojtěch.
4. If the notification fails the request returns 502. If only the confirmation
   fails, the request still succeeds — the enquiry already reached Vojtěch, so
   telling the visitor it was lost would be wrong.

All user input is HTML-escaped before being embedded in the HTML email body.

Sender and recipient are constants at the top of `src/pages/api/contact.ts`.

## Deployment

Push to `main` → GitHub Actions builds and deploys to Cloudflare Workers.
Deploy manually with `npm run deploy`.

Note that `npm run preview` runs the actual Worker through Wrangler, which is a
closer approximation of production than `npm run dev`.

## Notes & known TODOs

- **Domain mismatch:** `astro.config.mjs` sets `site: 'https://brutech.cz'` (and still
  carries a TODO to confirm it), but the contact email is on **`bru-tech.cz`**. `site`
  drives canonical URLs, the sitemap and absolute OG image URLs, so if the live domain
  is `bru-tech.cz` this must be corrected — otherwise SEO metadata points at the wrong host.
- **No spam protection.** `/api/contact` is a public endpoint with no CAPTCHA or rate
  limiting; a bot can drain the 300/day Brevo quota. Cloudflare Turnstile is the natural fix.
- **Images are not optimised at runtime.** The Cloudflare adapter can't run `sharp`, so
  only prerendered pages get build-time optimisation (the build warns about this).
