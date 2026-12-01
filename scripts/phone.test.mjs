import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, isValidPhone } from '../src/lib/phone.js';

test('normalizes common phone formatting', () => {
  assert.equal(normalizePhone(' 081-234 5678 '), '0812345678');
  assert.equal(normalizePhone('+66 (81) 234.5678'), '+66812345678');
});

test('accepts 8–15 digits with an optional leading plus', () => {
  assert.ok(isValidPhone('0812345678'));
  assert.ok(isValidPhone('+66 81 234 5678'));
  assert.ok(!isValidPhone('12345'));
  assert.ok(!isValidPhone('08-ABC-5678'));
  assert.ok(!isValidPhone('66+812345678'));
  assert.ok(!isValidPhone(''));
});
