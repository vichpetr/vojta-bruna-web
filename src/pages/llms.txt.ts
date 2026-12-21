import type { APIRoute } from 'astro';
import services from '../data/services.json';
import weldingMaterials from '../data/welding-materials.json';
import products from '../data/products.json';
import machines from '../data/machines.json';
import certifications from '../data/certifications.json';
import faqs from '../data/faq.json';
import partners from '../data/partners.json';
import socials from '../data/social.json';

export const GET: APIRoute = ({ site }) => {
  const body = `# BRUTECH

> Řemeslná firma zaměřená na svařování TIG/MIG/MAG, zámečnictví, výrobu ocelových konstrukcí
> a svařenců.
> Sídlo: Libecina 29, 566 01 Vysoké Mýto, Česká republika.
> Působnost: Pardubický a Královéhradecký kraj, u větších celků celá ČR.

## Kontakt

- Kontaktní osoba: Vojtěch Brůna (svářeč a strojní inženýr)
- IČO: 05997194, DIČ: CZ8802073830
- Telefon: +420 776 023 295
- E-mail: info@bru-tech.cz
- Provozní doba: po telefonické domluvě
- Web: [bru-tech.cz](${site?.href ?? 'https://bru-tech.cz/'})
${socials.map((s) => `- ${s.name}: [${s.label}](${s.url})`).join('\n')}

## Služby

${[...services, ...weldingMaterials].map((s) => `### ${s.title}\n\n${s.description}\n\nDetail: ${new URL(`/sluzby/${s.slug}/`, site ?? 'https://bru-tech.cz').href}\n\n${s.features.map((f) => `- ${f}`).join('\n')}`).join('\n\n')}

## Produkty

${products.map((p) => `### ${p.name}: ${p.tagline}\n\n${p.description}\n\nDetail a poptávka: ${new URL(`/produkty/${p.slug}/`, site ?? 'https://bru-tech.cz').href}\n\n${p.functions.map((f) => `- ${f.title}: ${f.lead}`).join('\n')}\n\nKonfigurace: ${p.configuration.map((c) => c.title).join('; ')}.\n\nTechnické údaje:\n\n${p.specs.map((s) => `- ${s.label}: ${s.value}`).join('\n')}\n\nČasté dotazy:\n\n${p.faq.map((f) => `- ${f.question} ${f.answer}`).join('\n')}`).join('\n\n')}

## Strojní vybavení

${machines.map((m) => `- ${m.name} (${m.badge.toLowerCase()}): ${m.description}`).join('\n')}

## Certifikace a kvalifikace

${certifications.map((c) => `- ${c.title} (${c.code}), ${c.issuer}, ${c.year}: ${c.description}`).join('\n')}

## Spolupracujeme s

${partners.map((p) => `- [${p.name}](${p.url}): ${p.description}`).join('\n')}

## Časté dotazy

${faqs.map((f) => `### ${f.question}\n\n${f.answer}`).join('\n\n')}
`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
