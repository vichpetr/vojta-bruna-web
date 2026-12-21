import test from 'node:test';
import assert from 'node:assert/strict';
import products from '../src/data/products.json' with { type: 'json' };
import { AI_CATALOG, SKILL_DESCRIPTION, SKILL_MD, SKILL_NAME, allServices, productMarkdown, serviceMarkdown } from '../src/lib/agents/content.ts';
import { markdownAsset, prefersMarkdown, respondForAgents } from '../src/lib/agents/negotiation.ts';

const html = async () => new Response('<h1>x</h1>', { headers: { 'Content-Type': 'text/html' } });
const assets = {
  async fetch(request: Request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/sluzby/svarovani') return new Response(null, { status: 307, headers: { Location: '/sluzby/svarovani/' } });
    return pathname === '/llms.txt' || pathname === '/sluzby/svarovani.md'
      ? new Response(`# ${pathname}`, { headers: { 'Content-Type': 'text/plain', ETag: '"a"' } })
      : new Response(null, { status: 404 });
  },
};
const get = (path: string, accept?: string, method = 'GET') =>
  respondForAgents(new Request(`https://bru-tech.cz${path}`, { method, headers: accept ? { Accept: accept } : {} }), assets, html);

test('markdown is served only when explicitly preferred', () => {
  assert.equal(prefersMarkdown('text/markdown'), true);
  assert.equal(prefersMarkdown('text/markdown, text/html;q=0.9, */*;q=0.1'), true);
  assert.equal(prefersMarkdown('text/html, text/markdown;q=0.5'), false);
  assert.equal(prefersMarkdown('text/markdown;q=0'), false);
  assert.equal(prefersMarkdown('text/html,application/xhtml+xml,*/*;q=0.8'), false);
  assert.equal(prefersMarkdown(null), false);
});

test('only public content pages have a markdown version', () => {
  assert.equal(markdownAsset('/'), '/llms.txt');
  assert.equal(markdownAsset('/sluzby/svarovani/'), '/sluzby/svarovani.md');
  for (const path of ['/admin', '/admin/', '/api/contact', '/nabidka/abc', '/produkty/x/y']) assert.equal(markdownAsset(path), null, path);
});

test('both representations vary on Accept, homepage advertises agent resources', async () => {
  const md = await get('/', 'text/markdown');
  assert.equal(md.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(md.headers.get('ETag'), null);
  const page = await get('/');
  assert.equal(page.headers.get('Content-Type'), 'text/html');
  for (const res of [md, page]) {
    assert.equal(res.headers.get('Vary'), 'Accept');
    assert.match(res.headers.get('Link') ?? '', /rel="ai-catalog"/);
  }
  assert.equal((await get('/sluzby/svarovani/')).headers.get('Link'), null);
});

test('missing markdown falls back to HTML and other requests stay untouched', async () => {
  assert.equal((await get('/produkty/neexistuje/', 'text/markdown')).headers.get('Content-Type'), 'text/html');
  assert.equal((await get('/admin', 'text/markdown')).headers.get('Vary'), null);
  assert.equal((await get('/', 'text/markdown', 'POST')).headers.get('Vary'), null);
});

test('prerendered pages keep the trailing slash redirect', async () => {
  const res = await get('/sluzby/svarovani');
  assert.equal(res.status, 307);
  assert.equal(res.headers.get('Location'), '/sluzby/svarovani/');
});

test('every product and service has complete markdown', () => {
  const docs = [...products.map((p) => productMarkdown(p.slug)), ...allServices.map((s) => serviceMarkdown(s.slug)), SKILL_MD];
  for (const text of docs) {
    assert.ok(text && text.length > 300);
    assert.doesNotMatch(text, /undefined|\[object Object\]/);
  }
});

test('skill and catalog follow the discovery specifications', () => {
  assert.match(SKILL_NAME, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(SKILL_DESCRIPTION.length <= 1024);
  for (const entry of AI_CATALOG.entries) {
    assert.match(entry.identifier, /^urn:air:bru-tech\.cz:[a-z0-9-]+(:[a-z0-9-]+)?$/);
    assert.ok(entry.representativeQueries.length >= 2 && entry.representativeQueries.length <= 5);
  }
});
