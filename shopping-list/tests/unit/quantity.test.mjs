// The quantity pickers: a minus/plus counter and a weight wheel in steps of 50 grams.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weightSteps, formatWeight, countOf, stepCount, weightOf } from '../../js/quantity.js';
import he from '../../i18n/he.js';
import en from '../../i18n/en.js';

test('the wheel goes from 50 grams to 5 kilos in steps of 50', () => {
  const steps = weightSteps();
  assert.equal(steps[0], 50);
  assert.equal(steps.at(-1), 5000);
  assert.equal(steps.length, 100);
});

test('weights read in grams under a kilo and in kilos from there', () => {
  assert.equal(formatWeight(250, he), '250 גרם');
  assert.equal(formatWeight(1000, he), '1 ק״ג');
  assert.equal(formatWeight(1050, he), '1.05 ק״ג');
  assert.equal(formatWeight(1500, en), '1.5 kg');
  assert.equal(weightOf('1.5 ק״ג', he), 1500);
  assert.equal(weightOf('2 חבילות', he), 0);
});

test('the counter steps between nothing and 99', () => {
  assert.equal(stepCount('', 1), '1');
  assert.equal(stepCount('1', -1), '');
  assert.equal(stepCount('', -1), '');
  assert.equal(stepCount('99', 1), '99');
  assert.equal(stepCount('קילו', 1), '1');
  assert.equal(countOf(' 3 '), 3);
  assert.equal(countOf('2 חבילות'), 0);
});
