import { test, expect } from '@playwright/test';

// activeColor for options that are on, and secondary text and control
// edges mixed from the theme's text and card colours.

const setOptions = (page, options) => page.addInitScript((opts) => {
  window.AccessibleWebWidgetOptions = opts;
}, options);

test('language backgrounds keep their fallback outside the color-mix feature query', async ({ page }) => {
  await page.goto('index.html');
  const colors = await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(window.AccessibleWebWidget.instance.getWidgetUiStyles());
    const rules = [...sheet.cssRules];
    const guarded = rules.filter(rule => rule instanceof CSSSupportsRule && rule.conditionText.includes('color-mix'))
      .flatMap(rule => [...rule.cssRules]);
    const background = (list, selector) => list.find(rule => rule.selectorText === selector)?.style.backgroundColor;
    return ['.acc-lang-summary:hover', '.acc-lang-item.selected'].map(selector => ({
      fallback: background(rules, selector),
      supported: background(guarded, selector)
    }));
  });
  expect(colors).toEqual([
    { fallback: 'rgba(0, 114, 228, 0.06)', supported: expect.stringContaining('color-mix(') },
    { fallback: 'rgba(0, 114, 228, 0.08)', supported: expect.stringContaining('color-mix(') }
  ]);
});

// Turns Line Height on and reads what an option that is on looks like.
// Colours are read through a canvas, since color-mix() comes back in
// other colour spaces.
const onStateLook = async (page) => {
  await page.locator('.acc-toggle-btn').click();
  await page.locator('.acc-btn[data-key="line-spacing"]').click();
  // The step dots fade to their colour.
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const root = document.getElementById('acc-widget-host').shadowRoot;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgb = (color) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return `rgb(${r}, ${g}, ${b})`;
    };
    const style = (selector) => getComputedStyle(root.querySelector(selector));
    const lum = (color) => {
      const [r, g, b] = color.match(/\d+/g).map(Number).map((v) => {
        const unit = v / 255;
        return unit <= 0.03928 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const card = rgb(getComputedStyle(document.documentElement).getPropertyValue('--acc-card-bg'));
    const muted = rgb(style('.acc-card-row .acc-card-row-value').color);
    return {
      label: rgb(style('.acc-btn.acc-selected .acc-label').color),
      icon: rgb(style('.acc-btn.acc-selected svg').fill),
      dot: rgb(style('.acc-btn.acc-selected .acc-progress-dot.active').backgroundColor),
      summary: rgb(style('.acc-profiles-summary').color),
      mutedContrast: contrast(muted, card)
    };
  });
};

test('without activeColor, options that are on keep the brand colour, and notes stay readable', async ({ page }) => {
  await page.goto('index.html');
  const look = await onStateLook(page);
  expect(look.label).toBe('rgb(0, 114, 228)');
  expect(look.icon).toBe('rgb(0, 114, 228)');
  expect(look.dot).toBe('rgb(0, 114, 228)');
  expect(look.summary).toBe('rgb(0, 114, 228)');
  expect(look.mutedContrast).toBeGreaterThanOrEqual(4.5);
});

test('activeColor draws the options that are on, so a light brand colour stays readable', async ({ page }) => {
  await setOptions(page, {
    lang: 'en',
    theme: { primaryColor: '#f6d44a', textColorInverted: '#2e2419', activeColor: '#6b5200' }
  });
  await page.goto('index.html');
  const look = await onStateLook(page);
  expect(look.label).toBe('rgb(107, 82, 0)');
  expect(look.icon).toBe('rgb(107, 82, 0)');
  expect(look.dot).toBe('rgb(107, 82, 0)');
  expect(look.summary).toBe('rgb(107, 82, 0)');
});

test('notes and secondary text follow a dark card', async ({ page }) => {
  await setOptions(page, {
    lang: 'en',
    theme: { cardBackground: '#1d2530', backgroundColor: '#1d2530', textColor: '#e8ecf1', activeColor: '#e8ecf1' }
  });
  await page.goto('index.html');
  const look = await onStateLook(page);
  // A fixed grey (#5b6472) would be about 2:1 here.
  expect(look.mutedContrast).toBeGreaterThanOrEqual(4.5);
});
