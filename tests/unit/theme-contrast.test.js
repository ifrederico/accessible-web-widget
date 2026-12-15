import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findThemeContrastProblems, THEME_COLOR_KEYS, THEME_CONTRAST_PAIRS } from '../../src/features/theme-contrast.js';
import { THEME_OPTION_KEYS } from '../../src/theme-options.js';
import { WIDGET_THEME } from '../../src/constants/theme.js';

// In the browser the colours come resolved to rgb(); here the hex values
// are turned into the same {r, g, b, a}.
const hex = (value) => {
  const digits = value.replace('#', '');
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 };
};
const colorsOf = (theme) => Object.fromEntries(THEME_COLOR_KEYS.map((key) => [key, hex(theme[key])]));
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
  assert.deepEqual(
    problems({ ...WIDGET_THEME, primaryColor: '#f6d44a', textColorInverted: '#2e2419' }),
    ['primaryColor on cardBackground']
  );
});

test('a brand colour that is enough for icons (3:1) but not for text is reported as the "on" colour', () => {
  // #3d8fd9 is about 3.4:1 on white: the labels of options that are on are
  // text, so they need 4.5:1.
  const found = findThemeContrastProblems(colorsOf({ ...WIDGET_THEME, primaryColor: '#3d8fd9', textColorInverted: '#000000' }));
  assert.deepEqual(found.map(({ fg, bg }) => `${fg} on ${bg}`), ['primaryColor on cardBackground']);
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
