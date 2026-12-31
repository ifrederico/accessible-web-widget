import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WIDGET_THEME } from '../../src/constants/theme.js';

test('fontFamily is empty by default, so the panel keeps its own font', () => {
  assert.equal(WIDGET_THEME.fontFamily, '');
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
