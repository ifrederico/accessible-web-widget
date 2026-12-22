import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateMethods } from '../../src/state.js';

test('hasVisitorChoices ignores what the widget works out on every page', () => {
  const { hasVisitorChoices } = stateMethods;
  assert.equal(hasVisitorChoices({}), false);
  assert.equal(hasVisitorChoices({
    states: { 'pause-motion': true },
    systemDefaults: { 'pause-motion': true },
    lang: 'de',
    langUserSelected: false,
    launcherHiddenUntil: 0
  }), false);

  assert.equal(hasVisitorChoices({ states: { 'bold-text': true } }), true);
  assert.equal(hasVisitorChoices({ states: { 'pause-motion': false }, systemDefaults: {} }), true);
  assert.equal(hasVisitorChoices({ lang: 'de', langUserSelected: true }), true);
  assert.equal(hasVisitorChoices({ launcherSide: 'left' }), true);
  assert.equal(hasVisitorChoices({ launcherHiddenUntil: Date.now() + 1000 }), true);
});
