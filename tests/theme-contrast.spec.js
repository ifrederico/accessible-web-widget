import { test, expect } from '@playwright/test';

// The start-up check of a site's theme colours: a weak pair is reported
// in the console and used as given; a colour the browser cannot read is
// reported and replaced by the default.

const setOptions = (page, options) => page.addInitScript((opts) => {
  window.AccessibleWebWidgetOptions = opts;
}, options);

// The launcher's background is primaryColor; the menu header's text is
// textColorInverted, drawn on it.
const themeLook = async (page) => {
  const background = await page.locator('.acc-toggle-btn').evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator('.acc-toggle-btn').click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  const headerText = await page.evaluate(() => {
    const root = document.getElementById('acc-widget-host').shadowRoot;
    return getComputedStyle(root.querySelector('.acc-menu-title .acc-label')).color;
  });
  return { background, headerText };
};

// Console warnings about the theme, collected from the widget only.
const collectThemeWarnings = (page) => {
  const warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().startsWith('AccessibleWebWidget: theme')) warnings.push(message.text());
  });
  return warnings;
};

test('the default theme logs no contrast warning', async ({ page }) => {
  const warnings = collectThemeWarnings(page);
  await page.goto('index.html');
  await expect(page.locator('.acc-toggle-btn')).toBeVisible();
  expect(warnings).toEqual([]);
});

test('a weak colour pair is reported in the console, and the widget still uses the site\'s colours', async ({ page }) => {
  const warnings = collectThemeWarnings(page);
  // rgb() and a named colour go through the browser's own colour
  // parsing, not a hex pattern.
  await setOptions(page, { lang: 'en', theme: { primaryColor: 'rgb(246, 212, 74)', textColorInverted: 'white' } });
  await page.goto('index.html');
  await expect(page.locator('.acc-toggle-btn')).toBeVisible();
  expect(warnings).toHaveLength(2);
  expect(warnings[0]).toMatch(/textColorInverted "white" on primaryColor "rgb\(246, 212, 74\)" has a contrast of 1\.\d\d:1; .* at least 4\.5:1/);
  expect(warnings[1]).toMatch(/primaryColor .* on cardBackground .* at least 4\.5:1/);
  const look = await themeLook(page);
  expect(look.background).toBe('rgb(246, 212, 74)');
  expect(look.headerText).toBe('rgb(255, 255, 255)');
});

test('a theme colour the browser cannot read falls back to the default, with a warning', async ({ page }) => {
  const warnings = collectThemeWarnings(page);
  await setOptions(page, { lang: 'en', theme: { textColorInverted: '#2e24', primaryColor: 'not-a-colour' } });
  await page.goto('index.html');
  await expect(page.locator('.acc-toggle-btn')).toBeVisible();
  expect(warnings).toEqual([
    'AccessibleWebWidget: theme primaryColor "not-a-colour" is not a CSS colour; the default #0072e4 is used.'
  ]);
  // "#2e24" is a valid four-digit hex colour (#22ee22, 27% opaque), so it
  // is kept; only the unreadable one is replaced. Being see-through, its
  // real background is unknown, so it is not measured either.
  const look = await themeLook(page);
  expect(look.background).toBe('rgb(0, 114, 228)');
  expect(look.headerText).toBe('rgba(34, 238, 34, 0.267)');
});

test('without activeColor, a light brand colour is reported for the options that are on', async ({ page }) => {
  const warnings = collectThemeWarnings(page);
  await setOptions(page, { lang: 'en', theme: { primaryColor: '#f6d44a', textColorInverted: '#2e2419' } });
  await page.goto('index.html');
  await expect(page.locator('.acc-toggle-btn')).toBeVisible();
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toMatch(/theme primaryColor "#f6d44a" \(activeColor is not set\) on cardBackground "#ffffff" has a contrast of 1\.\d\d:1; .* Set activeColor to a colour that does\.$/);
});
