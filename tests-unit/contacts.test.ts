import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, normalizeIco, normalizePhone, formatPhone } from '../src/lib/admin/contacts.ts';

test('telefon do tvaru +420', () => {
  assert.equal(normalizePhone('776 023 295'), '+420776023295');
  assert.equal(normalizePhone('+420 776-023-295'), '+420776023295');
  assert.equal(normalizePhone('00421 905 123 456'), '+421905123456');
  assert.equal(normalizePhone('123'), null);
  assert.equal(formatPhone('+420776023295'), '+420 776 023 295');
});

test('e-mail malými písmeny', () => {
  assert.equal(normalizeEmail(' Info@Bru-Tech.cz '), 'info@bru-tech.cz');
  assert.equal(normalizeEmail('neplatny'), null);
});

test('IČO s kontrolní číslicí', () => {
  assert.equal(normalizeIco('05997194'), '05997194');
  assert.equal(normalizeIco('5997194'), '05997194');
  assert.equal(normalizeIco('05997195'), null);
  assert.equal(normalizeIco('abc'), null);
});
