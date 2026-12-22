import { test, expect } from '@playwright/test';

// The fontFamily theme option: the panel and the report use the site's
// font, including one the page defines itself with @font-face.

const setOptions = (page, options) => page.addInitScript((opts) => {
  window.AccessibleWebWidgetOptions = opts;
}, options);

// A typeface the host page defines itself; the panel lives in a shadow
// root and should still be able to use it.
const addPageFont = (page) => page.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '@font-face { font-family: "Example Sans"; src: url("fonts/Lexend-Regular.woff2") format("woff2"); }';
    document.head.appendChild(style);
  });
});

const panelFonts = (page) => page.evaluate(() => {
  const root = document.getElementById('acc-widget-host').shadowRoot;
  const font = (selector) => getComputedStyle(root.querySelector(selector)).fontFamily;
  return {
    title: font('.acc-menu-title .acc-label'),
    tile: font('.acc-btn[data-key="text-scale"] .acc-label')
  };
});

test('without fontFamily the panel keeps its own font and no variable is set', async ({ page }) => {
  await page.goto('index.html');
  await page.locator('.acc-toggle-btn').click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  const fonts = await panelFonts(page);
  expect(fonts.title).toContain('AccessibleWeb Inter');
  expect(fonts.tile).toContain('AccessibleWeb Inter');
  const fontVar = await page.evaluate(() => document.documentElement.style.getPropertyValue('--acc-font-family'));
  expect(fontVar).toBe('');
});

test('fontFamily draws the panel in a font the page defines', async ({ page }) => {
  await addPageFont(page);
  await setOptions(page, { lang: 'en', theme: { fontFamily: '"Example Sans", sans-serif' } });
  await page.goto('index.html');
  await page.locator('.acc-toggle-btn').click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  const fonts = await panelFonts(page);
  expect(fonts.title).toBe('"Example Sans", sans-serif');
  expect(fonts.tile).toBe('"Example Sans", sans-serif');

  // The browser loads the font only when text inside the shadow root uses it.
  await expect.poll(() => page.evaluate(() =>
    [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'Example Sans' && face.status === 'loaded')
  )).toBe(true);
});

test('a top-level fontFamily option works like the one in theme', async ({ page }) => {
  await setOptions(page, { lang: 'en', fontFamily: 'Georgia, serif' });
  await page.goto('index.html');
  await page.locator('.acc-toggle-btn').click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  expect((await panelFonts(page)).tile).toBe('Georgia, serif');
});
