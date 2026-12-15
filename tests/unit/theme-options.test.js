import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readThemeOptions, themeVariables, THEME_OPTION_KEYS } from '../../src/theme-options.js';
import { WIDGET_THEME } from '../../src/constants/theme.js';

test('fontFamily and textColorInverted are read from options.theme, and a top-level option wins', () => {
  const read = readThemeOptions({
    theme: { fontFamily: '"Example Sans", sans-serif', textColorInverted: '#2e2419' },
    textColorInverted: '#000000'
  });
  assert.equal(read.fontFamily, '"Example Sans", sans-serif');
  assert.equal(read.textColorInverted, '#000000');
});

test('blank, null and undefined theme values are left out, so the defaults stay', () => {
  const read = readThemeOptions({ theme: { fontFamily: '   ', textColorInverted: null, focusRingColor: undefined } });
  assert.deepEqual(read, {});
  const theme = { ...WIDGET_THEME, ...read };
  assert.equal(theme.textColorInverted, WIDGET_THEME.textColorInverted);
  assert.equal(theme.fontFamily, '');
});

test('values are trimmed, and options that are not theme keys are ignored', () => {
  const read = readThemeOptions({ fontFamily: '  Georgia, serif \n', lang: 'de', menuFont: 'system' });
  assert.deepEqual(read, { fontFamily: 'Georgia, serif' });
});

test('a theme that is not an object is ignored', () => {
  assert.deepEqual(readThemeOptions({ theme: 'dark' }), {});
  assert.deepEqual(readThemeOptions(null), {});
});

test('every theme key a site can set has a default', () => {
  const missing = THEME_OPTION_KEYS.filter((key) => !(key in WIDGET_THEME));
  assert.deepEqual(missing, []);
});

test('the default theme writes no "undefined": an unset font removes its variable', () => {
  const vars = themeVariables(WIDGET_THEME);
  // An empty value makes setProperty remove the variable, so the stylesheet's
  // fallback (Inter or the system font) applies. The text "undefined" would
  // be taken as a font name and the panel would fall back to serif.
  assert.equal(vars['--acc-font-family'], '');
  const leaked = Object.entries(vars).filter(([, value]) => /undefined|null/.test(value));
  assert.deepEqual(leaked, []);
});

test('a theme missing keys still yields only strings', () => {
  const vars = themeVariables({ primaryColor: '#f6d44a', zIndex: 5 });
  assert.equal(vars['--acc-primary-color'], '#f6d44a');
  assert.equal(vars['--acc-widget-z-index'], '5');
  assert.equal(vars['--acc-text-color-inverted'], '');
  assert.ok(Object.values(vars).every((value) => typeof value === 'string'));
});

// The panel's font stacks must all go through the theme's font, or a site's
// fontFamily would reach some text and not the rest. Only monospace (code in
// the report) and inherit are exempt.
test('every panel font stack can be overridden by fontFamily', () => {
  for (const file of ['menu.css', 'report.css']) {
    const css = readFileSync(new URL(`../../src/styles/${file}`, import.meta.url), 'utf8');
    const stacks = [...css.matchAll(/font-family:\s*([^;]+);/g)].map((match) => match[1].trim());
    assert.ok(stacks.length > 0, `${file} has font stacks`);
    const bypassing = stacks.filter((stack) =>
      !stack.startsWith('var(--acc-font-family,') &&
      !/^inherit\b/.test(stack) &&
      !/monospace/.test(stack)
    );
    assert.deepEqual(bypassing, [], `${file} has a font stack that ignores fontFamily`);
  }
});
