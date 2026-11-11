-- Administrace a CRM BRUTECH (D1 databáze brutech-crm, binding DB).
-- Čas je ISO 8601 v UTC (datetime('now')), peníze v Kč bez DPH, pokud není uvedeno jinak.

-- Kdo se smí přihlásit do /admin (jen adresy na doméně bru-tech.cz).
CREATE TABLE IF NOT EXISTS admin_users (
  email TEXT PRIMARY KEY,
  name TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  last_login_at TEXT
);

-- Nastavení (klíč 'pricing' = sazby a konfigurace produktů jako JSON).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);

-- Každá uložená verze nastavení, aby šlo dohledat, kdo co změnil.
CREATE TABLE IF NOT EXISTS settings_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_settings_history_key ON settings_history (key, id);

-- Zdroje návštěv a sledovací odkazy bru-tech.cz/go/<slug>.
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,            -- google-ads | sklik | meta | youtube | inzerce | veletrh | tisk | email | jine
  campaign TEXT,
  target_path TEXT NOT NULL DEFAULT '/',
  preset TEXT,                      -- JSON předvolené konfigurace pro konfigurátor
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT
);

-- Kliknutí na sledovací odkaz po dnech (bez osobních údajů).
CREATE TABLE IF NOT EXISTS source_clicks (
  source_id INTEGER NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  day TEXT NOT NULL,                -- YYYY-MM-DD
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source_id, day)
);

-- Zákazníci. Firma se páruje podle IČO, osoba podle e-mailu nebo telefonu.
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'firma', -- firma | osoba
  name TEXT NOT NULL,               -- název firmy nebo jméno osoby
  contact_person TEXT,
  ico TEXT,
  dic TEXT,
  email TEXT,                       -- malými písmeny
  phone TEXT,                       -- normalizovaný, +420XXXXXXXXX
  street TEXT,
  city TEXT,
  zip TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_customers_ico ON customers (ico);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers (email);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (phone);

-- Poptávky.
CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,      -- POP-2026-001
  customer_id INTEGER REFERENCES customers (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'nova', -- nova | kontaktovano | nabidka | prijato | odmitnuto | vyroba | predano
  product TEXT,                     -- zavazi | arcan | sluzba | jine
  config TEXT,                      -- JSON CalcInput + transport
  quantity INTEGER NOT NULL DEFAULT 1,
  summary TEXT,                     -- čitelný popis konfigurace
  message TEXT,
  channel TEXT NOT NULL DEFAULT 'web', -- web | telefon | email | osobne | jine
  source_id INTEGER REFERENCES sources (id) ON DELETE SET NULL,
  attribution TEXT,                 -- JSON: první a poslední zdroj, UTM, gclid, fbclid
  contact_name TEXT,                -- údaje z formuláře v okamžiku poptávky
  contact_email TEXT,
  contact_phone TEXT,
  contact_company TEXT,
  contact_ico TEXT,
  value_estimate REAL,
  next_action_at TEXT,              -- YYYY-MM-DD, kdy se ozvat
  next_action_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries (status, created_at);
CREATE INDEX IF NOT EXISTS idx_inquiries_customer ON inquiries (customer_id);
CREATE INDEX IF NOT EXISTS idx_inquiries_source ON inquiries (source_id);

-- Časová osa poptávky: vznik, změny stavu, poznámky, nabídky.
CREATE TABLE IF NOT EXISTS inquiry_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inquiry_id INTEGER NOT NULL REFERENCES inquiries (id) ON DELETE CASCADE,
  type TEXT NOT NULL,               -- vytvoreno | stav | poznamka | nabidka | email
  body TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_inquiry_events ON inquiry_events (inquiry_id, id);

-- Cenové nabídky. Položky se ukládají s cenami v okamžiku vytvoření.
CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,      -- NAB-2026-001
  inquiry_id INTEGER REFERENCES inquiries (id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'koncept', -- koncept | odeslano | prijato | odmitnuto | propadlo
  title TEXT,
  intro TEXT,
  items TEXT NOT NULL,              -- JSON [{name, description, qty, unit, unitPrice}]
  calc TEXT,                        -- JSON vstup kalkulace, ze které nabídka vznikla
  discount_pct REAL NOT NULL DEFAULT 0,
  transport_label TEXT,
  transport_price REAL NOT NULL DEFAULT 0,
  vat_rate REAL NOT NULL DEFAULT 21,
  total_net REAL NOT NULL DEFAULT 0,
  total_vat REAL NOT NULL DEFAULT 0,
  total_gross REAL NOT NULL DEFAULT 0,
  cost_estimate REAL,               -- interní výrobní náklady (zákazník nevidí)
  valid_until TEXT,                 -- YYYY-MM-DD
  delivery_term TEXT,
  note TEXT,
  public_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  sent_at TEXT,
  accepted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_quotes_inquiry ON quotes (inquiry_id);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes (status, created_at);
