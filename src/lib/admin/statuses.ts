export type Tone = 'slate' | 'orange' | 'blue' | 'green' | 'red' | 'violet';

export const INQUIRY_STATUS: Record<string, { label: string; tone: Tone; open: boolean }> = {
  nova: { label: 'Nová', tone: 'orange', open: true },
  kontaktovano: { label: 'Kontaktováno', tone: 'blue', open: true },
  nabidka: { label: 'Nabídka odeslána', tone: 'violet', open: true },
  prijato: { label: 'Přijato', tone: 'green', open: false },
  vyroba: { label: 'Ve výrobě', tone: 'green', open: false },
  predano: { label: 'Předáno', tone: 'slate', open: false },
  odmitnuto: { label: 'Odmítnuto', tone: 'red', open: false },
};

export const QUOTE_STATUS: Record<string, { label: string; tone: Tone }> = {
  koncept: { label: 'Koncept', tone: 'slate' },
  odeslano: { label: 'Odesláno', tone: 'violet' },
  prijato: { label: 'Přijato', tone: 'green' },
  odmitnuto: { label: 'Odmítnuto', tone: 'red' },
  propadlo: { label: 'Propadlo', tone: 'slate' },
};

export const CHANNELS: Record<string, string> = {
  'google-ads': 'Google Ads',
  sklik: 'Sklik',
  meta: 'Facebook / Instagram',
  'google-profil': 'Firemní profil Google',
  'firmy-cz': 'Firmy.cz',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  inzerce: 'Inzertní portál',
  veletrh: 'Veletrh / akce',
  tisk: 'Tisk / leták',
  email: 'E-mail',
  jine: 'Jiné',
};

export const INQUIRY_CHANNELS: Record<string, string> = {
  web: 'Web',
  telefon: 'Telefon',
  email: 'E-mail',
  osobne: 'Osobně',
  jine: 'Jiné',
};

export const PRODUCTS: Record<string, string> = {
  zavazi: 'Betonové závaží',
  arcan: 'ARCAN',
  sluzba: 'Svařování / zámečnictví',
  jine: 'Jiné',
};
