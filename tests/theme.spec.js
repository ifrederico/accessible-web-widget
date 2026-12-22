import { test, expect } from '@playwright/test';

// Theme options a site passes to match its corporate identity, as far as
// they reach the launcher button.

const setOptions = (page, options) => page.addInitScript((opts) => {
  window.AccessibleWebWidgetOptions = opts;
}, options);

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

test('without theme options the launcher looks as before', async ({ page }) => {
  await page.goto('index.html');
  await page.locator('.acc-toggle-btn').focus();
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(0, 114, 228)');
  expect(look.icon).toBe('rgb(255, 255, 255)');
  expect(look.focusRing).toBe('rgb(0, 114, 228)');
  expect(look.focusWidth).toBe('3px');
  expect(look.ring).toContain('rgb(255, 255, 255) 0px 0px 0px 6px inset');
});

test('a light brand colour gets a dark launcher icon and the site\'s focus ring', async ({ page }) => {
  await setOptions(page, {
    lang: 'en',
    theme: {
      primaryColor: '#f6d44a',
      textColorInverted: '#2e2419',
      focusRingColor: '#2e2419'
    }
  });
  await page.goto('index.html');
  await page.locator('.acc-toggle-btn').focus();
  const look = await launcherLook(page);
  expect(look.background).toBe('rgb(246, 212, 74)');
  expect(look.icon).toBe('rgb(46, 36, 25)');
  // The launcher's focus ring follows focusRingColor like the panel's,
  // not the (here light) brand colour.
  expect(look.focusRing).toBe('rgb(46, 36, 25)');
  // The inner ring is drawn in the icon's colour too, not white.
  expect(look.ring).toContain('rgb(46, 36, 25) 0px 0px 0px 6px inset');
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
