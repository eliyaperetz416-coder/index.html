// The first-run questions: what gets saved from the form.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.location ??= { search: '' };
const { profileFromForm, needsProfile, PRIVACY_VERSION } = await import('../../js/profile.js');

const NOW = { now: true };

test('nothing is saved without the agreement or a name', () => {
  assert.equal(profileFromForm({ name: 'דנה', consent: false }, null, NOW), null);
  assert.equal(profileFromForm({ name: '   ', consent: true }, null, NOW), null);
});

test('name, agreement, how you heard and e-mail updates', () => {
  assert.deepEqual(profileFromForm({ name: '  דנה   כהן ', consent: true, heardFrom: 'friend', marketing: true }, null, NOW), {
    name: 'דנה כהן', consentAt: NOW, consentVersion: PRIVACY_VERSION, marketing: true, marketingAt: NOW, heardFrom: 'friend',
  });
});

test('an unknown "heard from" is dropped; updates stay off unless chosen', () => {
  const p = profileFromForm({ name: 'Dana', consent: true, heardFrom: '<b>x</b>' }, null, NOW);
  assert.equal('heardFrom' in p, false);
  assert.equal(p.marketing, false);
  assert.equal('marketingAt' in p, false);
});

test('changing the name later keeps the earlier answers and when updates were agreed', () => {
  const before = { name: 'Dana', heardFrom: 'social', marketing: true, marketingAt: 'then' };
  const p = profileFromForm({ name: 'Dani', consent: true, heardFrom: '', marketing: true }, before, NOW);
  assert.equal(p.heardFrom, 'social');
  assert.equal(p.marketingAt, 'then');
});

test('asked when there is no answer yet, or the privacy policy changed', () => {
  assert.equal(needsProfile(null), true);
  assert.equal(needsProfile({ name: 'D', consentAt: 1, consentVersion: 'old' }), true);
  assert.equal(needsProfile({ name: 'D', consentAt: 1, consentVersion: PRIVACY_VERSION }), false);
});

test('changing the name keeps the original agreement time; a new policy version records a new one', () => {
  const before = { name: 'Dana', consentAt: 'then', consentVersion: PRIVACY_VERSION, marketing: false };
  assert.equal(profileFromForm({ name: 'Dani', consent: true }, before, NOW).consentAt, 'then');
  assert.equal(profileFromForm({ name: 'Dani', consent: true }, { ...before, consentVersion: 'old' }, NOW).consentAt, NOW);
});
