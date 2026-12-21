/**
 * Markdownové podoby stránek a skill pro AI agenty. Vše se skládá z dat v src/data;
 * kontaktní údaje tu schválně nejsou, mají jediný strojově čitelný zdroj v /llms.txt.
 */
import products from '../../data/products.json' with { type: 'json' };
import services from '../../data/services.json' with { type: 'json' };
import weldingMaterials from '../../data/welding-materials.json' with { type: 'json' };
import machines from '../../data/machines.json' with { type: 'json' };
import certifications from '../../data/certifications.json' with { type: 'json' };
import projects from '../../data/projects.json' with { type: 'json' };

const SITE = 'https://bru-tech.cz';
const FOOTER = `## Kontakt a poptávka\n\nKontakty a souhrn celého webu: ${SITE}/llms.txt`;

export const allServices = [...services, ...weldingMaterials];

type Block = string | false | undefined;
const doc = (...blocks: Block[]) => `${blocks.filter(Boolean).join('\n\n')}\n`;
const faqBlock = (faq: { question: string; answer: string }[]) =>
  `## Časté dotazy\n\n${faq.map((f) => `### ${f.question}\n\n${f.answer}`).join('\n\n')}`;

export function productMarkdown(slug: string): string | null {
  const p = products.find((item) => item.slug === slug);
  if (!p) return null;
  return doc(
    `# ${p.h1}`,
    `> ${p.summary}`,
    `URL: ${SITE}/produkty/${p.slug}/`,
    p.description,
    `## ${p.sections.audiences.title}\n\n${p.audiences.map((a) => `- ${a.title}: ${a.description}`).join('\n')}`,
    `## Funkce\n\n${p.functions.map((f) => `### ${f.title}\n\n${f.lead} ${f.description}`).join('\n\n')}`,
    `## Přínosy\n\n${p.benefits.map((b) => `- ${b.title}: ${b.description}`).join('\n')}`,
    `## Konfigurace\n\n${p.configuration.map((c) => `- ${c.title}: ${c.description}`).join('\n')}`,
    `## Technické údaje\n\n${[...p.specs, ...p.protection].map((s) => `- ${s.label}: ${s.value}`).join('\n')}`,
    faqBlock(p.faq),
    FOOTER,
  );
}

export function serviceMarkdown(slug: string): string | null {
  const s = allServices.find((item) => item.slug === slug);
  if (!s) return null;
  const details = weldingMaterials.find((item) => item.slug === slug);
  const relatedMachines = machines.filter((m) => s.machines.includes(m.id));
  const relatedCertifications = certifications.filter((c) => s.certifications.includes(c.id));
  const relatedProjects = projects.filter((p) => (s.projects as string[]).includes(p.id));
  return doc(
    `# ${s.pageTitle}`,
    `URL: ${SITE}/sluzby/${s.slug}/`,
    s.description,
    s.features.map((f) => `- ${f}`).join('\n'),
    s.id === 'welding' &&
      `## Svařování podle materiálu\n\n${weldingMaterials.map((m) => `- [${m.title}](${SITE}/sluzby/${m.slug}/): ${m.description}`).join('\n')}`,
    details?.sections.map((section) => `## ${section.title}\n\n${section.text}`).join('\n\n'),
    `## Vybavení\n\n${relatedMachines.map((m) => `- ${m.name}: ${m.description}`).join('\n')}`,
    `## Kvalifikace svářeče\n\n${relatedCertifications.map((c) => `- ${c.title}, ${c.issuer}, ${c.year}: ${c.description}`).join('\n')}`,
    relatedProjects.length > 0 &&
      `## Vybrané realizace\n\n${relatedProjects.map((p) => `- ${p.title}: ${p.description} (${p.method}, ${p.material})`).join('\n')}`,
    details && faqBlock(details.faq),
    FOOTER,
  );
}

export const SKILL_NAME = 'brutech-poptavka';
export const SKILL_DESCRIPTION =
  'Připraví podklady k poptávce u firmy BRUTECH (Vysoké Mýto): svařování TIG/MIG/MAG, zámečnictví, ocelové konstrukce a závaží na traktor. Použij, když uživatel hledá dodavatele těchto prací nebo chce BRUTECH poptat.';

export const SKILL_MD = `---
name: ${SKILL_NAME}
description: "${SKILL_DESCRIPTION}"
---

# Poptávka u firmy BRUTECH

## 1. Ověř, že zakázka odpovídá nabídce

Načti ${SITE}/llms.txt. Je tam aktuální nabídka, působnost, časté dotazy a kontakty.
Podrobnosti získáš na adresách níže s hlavičkou \`Accept: text/markdown\`.

Služby:

${allServices.map((s) => `- ${s.title}: ${SITE}/sluzby/${s.slug}/`).join('\n')}

Výrobky:

${products.map((p) => `- ${p.name}: ${SITE}/produkty/${p.slug}/`).join('\n')}

## 2. Zjisti od uživatele zadání

U zakázkové výroby a svařování:

- co se má vyrobit nebo svařit a k čemu to bude sloužit,
- materiál, rozměry a tloušťka, pokud je uživatel zná,
- počet kusů a požadovaný termín,
- jestli má výkres nebo fotografie.

U výrobků:

${products.map((p) => `- ${p.name}: typ stroje; ${p.configuration.map((c) => c.title).join('; ')}`).join('\n')}

Chybějící údaje si nevymýšlej, uveď je v poptávce jako nevyjasněné.

## 3. Předej poptávku

Sestav stručný text poptávky česky a ukaž ho uživateli. Odeslat ho může formulářem
na ${SITE}/#kontakt, u výrobků formulářem na stránce výrobku, nebo e-mailem na adresu
z llms.txt. Formulář chrání ochrana proti robotům a vyžaduje souhlas uživatele, proto ho
odesílá uživatel sám.

Cenu ani termín neodhaduj, firma je stanoví v nabídce podle zadání.
`;

export const AI_CATALOG = {
  specVersion: '0.9',
  host: { displayName: 'BRUTECH', identifier: 'did:web:bru-tech.cz' },
  entries: [
    {
      identifier: `urn:air:bru-tech.cz:${SKILL_NAME}:skill`,
      type: 'application/agent-skills+md',
      url: `${SITE}/.well-known/agent-skills/${SKILL_NAME}/SKILL.md`,
      displayName: 'Poptávka u firmy BRUTECH',
      description: SKILL_DESCRIPTION,
      representativeQueries: [
        'Poptat svařování nerezu nebo hliníku ve Vysokém Mýtě',
        'Najít zámečníka na ocelovou konstrukci v Pardubickém kraji',
        'Jaké údaje jsou potřeba k poptávce betonového závaží na traktor',
      ],
    },
    {
      identifier: 'urn:air:bru-tech.cz:llms-txt',
      type: 'text/plain',
      url: `${SITE}/llms.txt`,
      displayName: 'Souhrn webu BRUTECH',
      description: 'Služby, výrobky, vybavení, certifikace, časté dotazy a kontakty firmy BRUTECH.',
      representativeQueries: [
        'Jaké služby nabízí BRUTECH',
        'Kontakt na svářeče ve Vysokém Mýtě',
        'Jaké svářečské certifikace má BRUTECH',
      ],
    },
  ],
};
