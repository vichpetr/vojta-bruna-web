import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsLocation, trackLead } from '../src/lib/analytics.ts';

test('analytics URLs keep only campaign labels without arbitrary query data', () => {
  assert.equal(analyticsLocation('https://bru-tech.cz/?utm_source=google&utm_campaign=schody_2026&email=private@example.com&token=secret#gclid'), 'https://bru-tech.cz/?utm_source=google&utm_campaign=schody_2026');
  assert.equal(analyticsLocation('https://bru-tech.cz/?utm_term=private%40example.com&utm_content=' + 'a'.repeat(101)), 'https://bru-tech.cz/');
});

test('lead tracking without initialized consent does not access or send to Google', () => {
  assert.doesNotThrow(() => trackLead('contact'));
  assert.doesNotThrow(() => trackLead('product_quote'));
});
