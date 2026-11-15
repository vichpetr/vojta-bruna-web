import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicIntakeEnabled, savePublicIntake } from '../src/lib/admin/settings.ts';
test('public intake is opt-in, fails closed, and can be disabled again', async () => {
  let value: string | null = null;
  const db = {
    prepare() { return { first: async () => value === null ? null : { value }, bind(v: string) { value = v; return this; } }; },
    async batch() { return []; },
  } as unknown as D1Database;
  assert.equal(await publicIntakeEnabled(), false);
  assert.equal(await publicIntakeEnabled(db), false);
  for (const invalid of ['false', '1', '"true"', '{}']) { value = invalid; assert.equal(await publicIntakeEnabled(db), false); }
  await savePublicIntake(db, true, 'admin@example.test');
  assert.equal(await publicIntakeEnabled(db), true);
  await savePublicIntake(db, false, 'admin@example.test');
  assert.equal(await publicIntakeEnabled(db), false);
  assert.equal(await publicIntakeEnabled({ prepare() { throw new Error('offline'); } } as unknown as D1Database), false);
});
