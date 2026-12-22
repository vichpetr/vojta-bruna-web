# AGENTS.md — BRUTECH web (vojta-bruna-web)

Web a administrace s CRM pro BRUTECH – Vojtěch Brůna (svařování, zámečnictví, betonová závaží, ARCAN). Vývojářský přehled je v [README.md](README.md), pravidla vzhledu v [GEMINI.md](GEMINI.md).

## Project profile
- Tasks: Notion database "Tikety — admin a CRM" (stránka Admin a CRM — zadání a tikety, https://app.notion.com/p/817663a8cac046fea69e94350edaff6b), ID prefix `BT-ADM-`. Nálezy z pravidelných kontrol webu jsou v samostatné databázi "Úkoly – nálezy z kontrol" (bez ID, klíč nálezu).
- Stack: Astro 7 (SSR, jedna `src/worker.ts`), Tailwind CSS 4, TypeScript strict, Node 24. Playwright E2E, unit testy přes `node --test`.
- Database: Cloudflare D1 `brutech-crm` (binding `DB`), migrace v `migrations/*.sql` přes `wrangler d1 migrations`. Preview má samostatnou D1 `brutech-crm-preview`. Produkční migrace se spouští ručně a před nasazením kódu, který ji potřebuje, a jen na výslovný pokyn.
- Hosting / deploy: Cloudflare Workers.
  - Prod: merge do `main` nasadí Cloudflare Workers Builds (nastaveno v dashboardu, ne v repu). Ručně `npm run deploy`.
  - Stage: Worker `vojta-bruna-web-preview` (env `preview`, bez cronu, bez e-mailů, bez produkčních secrets): `npx wrangler d1 migrations apply brutech-crm-preview --env preview --remote`, `CLOUDFLARE_ENV=preview npm run build`, `npx wrangler deploy --env preview`.
  - Secrets jen jménem, nikdy hodnotou: `SMTP_PASSWORD`, `SEZNAM_CLIENT_ID`, `SEZNAM_CLIENT_SECRET`, `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`. `DEV_AUTH_EMAIL` nesmí být nikdy nastaven v produkci.
- AI provider(s): žádný (`llms.txt` je statický souhrn webu pro LLM, ne volání AI).
- Checks: `npx astro check && npm run test:unit` (rychlá, totéž v CI spolu s `npm run build`) / plná: navíc `npx playwright test` (v CI neběží).
- Must change together:
  - Firemní údaje (adresa, IČO, DIČ, telefon, e-mail) ve čtyřech souborech: `src/components/Contact.astro`, `src/components/Footer.astro`, `src/layouts/Layout.astro` (JSON-LD), `src/pages/llms.txt.ts`.
  - Nový produkt: `src/data/products.json` plus mapování fotek v `Products.astro` a `produkty/[slug].astro`.
  - Sociální sítě: jen `src/data/social.json` (čte ho kontakt, patička, JSON-LD `sameAs` a `llms.txt`); nová síť potřebuje i ikonu v `SocialIcon.astro`.
  - `src/data/faq.json` krmí FAQ i JSON-LD `FAQPage`.
  - Měření, souhlas a cookies: `src/pages/ochrana-osobnich-udaju.astro` a `docs/google-analytics.md`.
  - Změna schématu: nový soubor v `migrations/` a zmínka v README.
- Auto-merge: off (privátní repo bez ochrany výchozí větve a `allow_auto_merge` vypnuto).

## Pravidla repa
- Výchozí větev je `main`, vše jde přes PR. Squash merge.
- Změny poptávkového formuláře a konfigurátoru zůstávají na samostatné větvi a PR do schválení; ostatní se průběžně merguje do `main`, pokud veřejný web zůstane funkční.
- Přepínač `public_intake` (nastavení v administraci, vlastní v každé D1) je výchozně VYPNUTÝ. Nezapínej ho a neměň bez pokynu.
- Do preview nikdy nekopíruj zákaznická data z produkční D1.
- Pracovní kopie: hlavní klon je `web/`, další větve jsou git worktrees vedle něj (`../<repo>-<branch>`).
