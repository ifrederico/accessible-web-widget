import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smartContrastMethods as sc } from '../../src/features/smart-contrast.js';
import { WIDGET_THEME } from '../../src/constants/theme.js';

const hex = (value) => {
  const digits = value.replace('#', '');
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 };
};

test('activeColor is empty by default, so options that are on keep primaryColor', () => {
  assert.equal(WIDGET_THEME.activeColor, '');
});

// The panel's secondary text and control edges are mixed from the theme's
// text and card colours (see --acc-muted-text and --acc-muted-edge in
// menu.css). The mix must keep them readable on the default white card
// and on a dark one: 4.5:1 for text, 3:1 for edges.
test('the muted text and edge mixes in menu.css stay readable on light and dark cards', () => {
  const css = readFileSync(new URL('../../src/styles/menu.css', import.meta.url), 'utf8');
  const share = (name) => {
    const match = new RegExp(`${name}:\\s*color-mix\\(in srgb, var\\(--acc-text-color\\) (\\d+)%, var\\(--acc-card-bg\\)\\)`).exec(css);
    assert.ok(match, `${name} is mixed from the text and card colours`);
    return Number(match[1]) / 100;
  };
  const mix = (a, b, t) => ({ r: a.r * t + b.r * (1 - t), g: a.g * t + b.g * (1 - t), b: a.b * t + b.b * (1 - t), a: 1 });
  const cards = [
    { text: WIDGET_THEME.textColor, card: WIDGET_THEME.cardBackground },
    { text: WIDGET_THEME.textColor, card: WIDGET_THEME.backgroundColor },
    { text: '#e8ecf1', card: '#1d2530' }
  ];
  for (const [name, min] of [['--acc-muted-text', 4.5], ['--acc-muted-edge', 3]]) {
    const t = share(name);
    for (const { text, card } of cards) {
      const ratio = sc.colorContrast(mix(hex(text), hex(card), t), hex(card));
      assert.ok(ratio >= min, `${name} on ${card}: ${ratio.toFixed(2)} < ${min}`);
    }
  }
});
