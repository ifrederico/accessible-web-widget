import { test, expect } from '@playwright/test';

// Theme options a site passes to match its corporate identity. The widget
// does no colour calculations: the site's colour pairs are used as given.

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

const launcherLook = (page) => page.locator('.acc-toggle-btn').evaluate((el) => {
  const button = getComputedStyle(el);
  return {
    background: button.backgroundColor,
    icon: getComputedStyle(el.querySelector('.acc-toggle-icon svg')).fill,
    focusRing: button.outlineColor,
    focusWidth: button.outlineWidth,
    ring: button.boxShadow
  };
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

const panelLook = (page) => page.evaluate(() => {
  const root = document.getElementById('acc-widget-host').shadowRoot;
  const style = (selector) => getComputedStyle(root.querySelector(selector));
  return {
    titleColor: style('.acc-menu-title .acc-label').color,
    titleFont: style('.acc-menu-title .acc-label').fontFamily,
    tileFont: style('.acc-btn[data-key="text-scale"] .acc-label').fontFamily,
    closeIcon: style('.acc-menu-close svg').fill
  };
});

test('without theme options the launcher and the panel look as before', async ({ page }) => {
  await page.goto('index.html');
  const launcher = page.locator('.acc-toggle-btn');
  await launcher.focus();
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(0, 114, 228)');
  expect(look.icon).toBe('rgb(255, 255, 255)');
  expect(look.focusRing).toBe('rgb(0, 114, 228)');
  expect(look.focusWidth).toBe('3px');
  expect(look.ring).toContain('rgb(255, 255, 255) 0px 0px 0px 6px inset');

  await launcher.click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  const panel = await panelLook(page);
  expect(panel.titleColor).toBe('rgb(255, 255, 255)');
  expect(panel.closeIcon).toBe('rgb(255, 255, 255)');
  expect(panel.titleFont).toContain('AccessibleWeb Inter');
  expect(panel.tileFont).toContain('AccessibleWeb Inter');
  // No font of the site's was asked for, so none is set.
  const fontVar = await page.evaluate(() => document.documentElement.style.getPropertyValue('--acc-font-family'));
  expect(fontVar).toBe('');
});

test('a light brand colour gets a dark launcher icon, the site\'s focus ring and font', async ({ page }) => {
  await addPageFont(page);
  await setOptions(page, {
    lang: 'en',
    theme: {
      primaryColor: '#f6d44a',
      textColorInverted: '#2e2419',
      focusRingColor: '#2e2419',
      fontFamily: '"Example Sans", sans-serif'
    }
  });
  await page.goto('index.html');
  const launcher = page.locator('.acc-toggle-btn');
  await launcher.focus();
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(246, 212, 74)');
  expect(look.icon).toBe('rgb(46, 36, 25)');
  // The launcher's focus ring follows focusRingColor like the panel's,
  // not the (here light) brand colour.
  expect(look.focusRing).toBe('rgb(46, 36, 25)');
  // The inner ring is drawn in the icon's colour too, not white.
  expect(look.ring).toContain('rgb(46, 36, 25) 0px 0px 0px 6px inset');

  await launcher.click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  const panel = await panelLook(page);
  expect(panel.titleColor).toBe('rgb(46, 36, 25)');
  expect(panel.closeIcon).toBe('rgb(46, 36, 25)');
  expect(panel.titleFont).toBe('"Example Sans", sans-serif');
  expect(panel.tileFont).toBe('"Example Sans", sans-serif');

  // The panel's text is drawn in the page's own font: the browser loads it
  // only when text inside the shadow root uses it.
  await expect.poll(() => page.evaluate(() =>
    [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'Example Sans' && face.status === 'loaded')
  )).toBe(true);

  // The panel's focus ring uses the same colour.
  await page.locator('.acc-btn[data-key="text-scale"]').focus();
  const tileRing = await page.locator('.acc-btn[data-key="text-scale"]').evaluate((el) => getComputedStyle(el).outlineColor);
  expect(tileRing).toBe('rgb(46, 36, 25)');
});

test('in high-contrast themes the system colours still win over the brand colours', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
  await setOptions(page, {
    lang: 'en',
    theme: { primaryColor: '#f6d44a', textColorInverted: '#2e2419' }
  });
  await page.goto('index.html');
  const seen = await page.locator('.acc-toggle-btn').evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.color = 'ButtonText';
    document.body.appendChild(probe);
    const buttonText = getComputedStyle(probe).color;
    probe.remove();
    return { icon: getComputedStyle(el.querySelector('.acc-toggle-icon svg')).fill, buttonText };
  });
  expect(seen.icon).toBe(seen.buttonText);
  expect(seen.icon).not.toBe('rgb(46, 36, 25)');
});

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
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(246, 212, 74)');
  expect(look.icon).toBe('rgb(255, 255, 255)');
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
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(0, 114, 228)');
  expect(look.icon).toBe('rgba(34, 238, 34, 0.267)');
});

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
  const warnings = collectThemeWarnings(page);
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
  expect(warnings).toEqual([]);
});

test('without activeColor, a light brand colour is reported for the options that are on', async ({ page }) => {
  const warnings = collectThemeWarnings(page);
  await setOptions(page, { lang: 'en', theme: { primaryColor: '#f6d44a', textColorInverted: '#2e2419' } });
  await page.goto('index.html');
  await expect(page.locator('.acc-toggle-btn')).toBeVisible();
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toMatch(/theme primaryColor "#f6d44a" \(activeColor is not set\) on cardBackground "#ffffff" has a contrast of 1\.\d\d:1; .* Set activeColor to a colour that does\.$/);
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
