import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECURITY_HEADERS, withSecurityHeaders } from '../src/lib/security-headers.ts';

test('SECURITY_HEADERS match the /* rule in public/_headers', () => {
  const rules = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8').split(/\n(?=\/)/);
  const lines = rules.find((rule) => rule.startsWith('/*\n'))!.split('\n');
  const fromFile: Record<string, string> = {};
  for (const line of lines) {
    const m = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
    if (m) fromFile[m[1]] = m[2].trim();
  }
  assert.deepEqual(fromFile, SECURITY_HEADERS);
});

test('withSecurityHeaders adds missing headers and keeps existing ones', () => {
  const res = withSecurityHeaders(new Response('x', { headers: { 'Referrer-Policy': 'same-origin' } }));
  for (const name of Object.keys(SECURITY_HEADERS)) assert.ok(res.headers.has(name), name);
  assert.equal(res.headers.get('Referrer-Policy'), 'same-origin');
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
});
