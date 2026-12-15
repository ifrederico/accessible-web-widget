import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findThemeContrastProblems, THEME_COLOR_KEYS, THEME_CONTRAST_PAIRS } from '../../src/features/theme-contrast.js';
import { smartContrastMethods as sc } from '../../src/features/smart-contrast.js';
import { THEME_OPTION_KEYS } from '../../src/theme-options.js';
import { WIDGET_THEME } from '../../src/constants/theme.js';

// In the browser the colours come resolved to rgb(); here the hex values
// are turned into the same {r, g, b, a}.
const hex = (value) => {
  const digits = value.replace('#', '');
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 };
};
const colorsOf = (theme) => Object.fromEntries(THEME_COLOR_KEYS.map((key) => [key, theme[key] ? hex(theme[key]) : null]));
const problems = (theme) => findThemeContrastProblems(colorsOf(theme)).map(({ fg, bg }) => `${fg} on ${bg}`);

test('the default theme meets WCAG AA on every pair the widget draws', () => {
  assert.deepEqual(problems(WIDGET_THEME), []);
});

test('a light brand colour with the default white text is reported for the header and launcher', () => {
  const found = findThemeContrastProblems(colorsOf({ ...WIDGET_THEME, primaryColor: '#f6d44a' }));
  const header = found.find(({ fg, bg }) => fg === 'textColorInverted' && bg === 'primaryColor');
  assert.ok(header, 'white on the light brand colour is reported');
  assert.ok(header.ratio < 2, `ratio ${header.ratio}`);
  assert.equal(header.min, 4.5);
});

test('a dark textColorInverted fixes the header, but the light brand colour still fails as the "on" colour', () => {
  // activeColor is not set, so options that are on are drawn in primaryColor.
  assert.equal(WIDGET_THEME.activeColor, '');
  assert.deepEqual(
    problems({ ...WIDGET_THEME, primaryColor: '#f6d44a', textColorInverted: '#2e2419' }),
    ['activeColor on cardBackground']
  );
});

test('a dark activeColor fixes the "on" colour of a light brand, and it is measured instead of primaryColor', () => {
  const theme = { ...WIDGET_THEME, primaryColor: '#f6d44a', textColorInverted: '#2e2419', activeColor: '#6b5200' };
  assert.deepEqual(problems(theme), []);
  // A light activeColor fails even on the default blue brand.
  assert.deepEqual(problems({ ...WIDGET_THEME, activeColor: '#f6d44a' }), ['activeColor on cardBackground']);
});

test('a brand colour that is enough for icons (3:1) but not for text is reported as the "on" colour', () => {
  // #3d8fd9 is about 3.4:1 on white: the labels of options that are on are
  // text, so they need 4.5:1.
  const found = findThemeContrastProblems(colorsOf({ ...WIDGET_THEME, primaryColor: '#3d8fd9', textColorInverted: '#000000' }));
  assert.deepEqual(found.map(({ fg, bg }) => `${fg} on ${bg}`), ['activeColor on cardBackground']);
  assert.ok(found[0].ratio > 3 && found[0].ratio < 4.5, `ratio ${found[0].ratio}`);
});

test('the threshold is 4.5:1 for text: #767676 on white passes, #777777 does not', () => {
  assert.deepEqual(problems({ ...WIDGET_THEME, textColor: '#767676', backgroundColor: '#ffffff' }), []);
  assert.deepEqual(
    problems({ ...WIDGET_THEME, textColor: '#777777', backgroundColor: '#ffffff' }),
    ['textColor on cardBackground', 'textColor on backgroundColor']
  );
});

test('a colour that is missing or see-through is not measured', () => {
  const colors = colorsOf({ ...WIDGET_THEME, primaryColor: '#f6d44a' });
  assert.ok(findThemeContrastProblems(colors).length > 0);
  assert.deepEqual(findThemeContrastProblems({ ...colors, primaryColor: null }), []);
  assert.deepEqual(findThemeContrastProblems({ ...colors, primaryColor: { ...colors.primaryColor, a: 0.5 } }), []);
});

test('every colour the check measures is a theme option a site can set', () => {
  const notSettable = THEME_COLOR_KEYS.filter((key) => !THEME_OPTION_KEYS.includes(key));
  assert.deepEqual(notSettable, []);
  assert.ok(THEME_CONTRAST_PAIRS.every(({ min }) => min >= 3));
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
