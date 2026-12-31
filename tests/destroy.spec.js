import { test, expect } from '@playwright/test';

// Records the listeners the widget's own script adds to window, document
// and media queries, and drops each one when removed or fired once.
// Simulate browsers that ignore the signal option. Listeners added by the page itself
// (or by Playwright) are left out: their stack does not pass through the
// widget bundle.
const trackWidgetListeners = (page) => page.addInitScript(() => {
  const records = new Set();
  window.__accListeners = records;
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const watched = (target) => target === window || target === document ||
    (typeof MediaQueryList !== 'undefined' && target instanceof MediaQueryList);
  const captureOf = (options) => (typeof options === 'boolean' ? options : !!(options && options.capture));
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (watched(this) && listener && /accessible-web-widget/.test(new Error().stack || '')) {
      const record = { target: this, type, listener, capture: captureOf(options) };
      records.add(record);
      const drop = () => records.delete(record);
      if (options && typeof options === 'object') {
        if (options.once) add.call(this, type, drop, { once: true, capture: record.capture });
        if (options.signal) options = { ...options, signal: undefined };
      }
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    const capture = captureOf(options);
    records.forEach((record) => {
      if (record.target === this && record.type === type && record.listener === listener && record.capture === capture) {
        records.delete(record);
      }
    });
    return remove.call(this, type, listener, options);
  };
});

const liveListeners = (page) => page.evaluate(() => [...window.__accListeners]
  .map((record) => `${record.target === window ? 'window' : record.target === document ? 'document' : 'media'}:${record.type}`)
  .sort());

// Everything the widget can leave on the page: its own elements, classes
// on <html> and <body>, marks on page elements, theme variables, styles
// and fonts.
const widgetTraces = (page) => page.evaluate(() => {
  const html = document.documentElement;
  const accClasses = (element) => [...element.classList].filter((name) => name.startsWith('acc-'));
  const marked = [...document.querySelectorAll('*')].filter((element) =>
    [...element.attributes].some((attribute) => attribute.name.startsWith('data-acc-')));
  return {
    host: !!document.getElementById('acc-widget-host'),
    elements: document.querySelectorAll('[id^="acc-"], [class*="acc-"]').length,
    htmlClasses: accClasses(html),
    bodyClasses: accClasses(document.body),
    marked: marked.length,
    inlineFontSizes: [...document.querySelectorAll('p, li, h1, h2, h3')].filter((element) => element.style.fontSize).length,
    themeVariables: [...html.style].filter((name) => name.startsWith('--acc-')),
    primaryColor: html.style.getPropertyValue('--acc-primary-color'),
    styleElements: document.querySelectorAll('style[id^="acc-"]').length,
    adoptedSheets: document.adoptedStyleSheets.length,
    menuFont: [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'AccessibleWeb Inter'),
    instance: !!window.AccessibleWebWidget.instance
  };
});

test('destroy() takes the widget and every effect off the page, and a new widget starts clean', async ({ page }) => {
  await trackWidgetListeners(page);
  await page.goto('index.html');
  const launcher = page.locator('.acc-toggle-btn');
  await launcher.click();
  // Options that leave styles, classes, inline sizes, page marks, extra
  // elements and listeners of their own behind.
  for (const key of ['bold-text', 'line-spacing', 'text-scale', 'reading-aid', 'tooltips']) {
    await page.locator(`.acc-btn[data-key="${key}"]`).click();
  }
  // Contrast: Smart, then Dark.
  await page.locator('.acc-btn[data-key="contrast-toggle"]').click();
  await page.locator('.acc-btn[data-key="contrast-toggle"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.acc-menu')).toBeHidden();

  const before = await widgetTraces(page);
  // The options really are on the page before it is torn down.
  expect(before.htmlClasses).toEqual(expect.arrayContaining(['acc-bold-text', 'acc-line-spacing', 'acc-dark-contrast']));
  expect(before.inlineFontSizes).toBeGreaterThan(0);
  expect(before.primaryColor).not.toBe('');
  expect(before.menuFont).toBe(true);
  expect(before.adoptedSheets).toBeGreaterThan(0);
  const listenersBefore = await liveListeners(page);
  expect(listenersBefore.length).toBeGreaterThan(0);
  const savedBefore = await page.evaluate(() => localStorage.getItem('accweb'));

  await page.evaluate(() => window.AccessibleWebWidget.instance.destroy());

  expect(await widgetTraces(page)).toEqual({
    host: false,
    elements: 0,
    htmlClasses: [],
    bodyClasses: [],
    marked: 0,
    inlineFontSizes: 0,
    themeVariables: [],
    primaryColor: '',
    styleElements: 0,
    adoptedSheets: 0,
    menuFont: false,
    instance: false
  });
  expect(await liveListeners(page)).toEqual([]);
  // The visitor's choices are kept for the next widget.
  expect(await page.evaluate(() => localStorage.getItem('accweb'))).toBe(savedBefore);

  // Starting a new widget brings back one button, the saved options, and
  // the same listeners as before: none are left over to double up.
  await page.evaluate(() => new window.AccessibleWebWidget().startAccessibleWebWidget());
  await expect(page.locator('#acc-widget-host')).toHaveCount(1);
  await expect(launcher).toHaveCount(1);
  expect(await page.evaluate(() => window.AccessibleWebWidget.instance !== null)).toBe(true);
  const after = await widgetTraces(page);
  expect(after.htmlClasses.sort()).toEqual(before.htmlClasses.sort());
  expect(await liveListeners(page)).toEqual(listenersBefore);

  await launcher.click();
  await expect(page.locator('.acc-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.acc-menu')).toBeHidden();
});

test('a destroyed widget stays down', async ({ page }) => {
  await page.goto('index.html');
  const widget = await page.evaluateHandle(() => window.AccessibleWebWidget.instance);
  await page.evaluate((instance) => {
    instance.destroy();
    instance.destroy();
    instance.startAccessibleWebWidget();
    return instance.open();
  }, widget).then((opened) => expect(opened).toBe(false));
  await expect(page.locator('#acc-widget-host')).toHaveCount(0);
  await expect(page.locator('.acc-toggle-btn')).toHaveCount(0);
});

test('destroy detaches pending image listeners before the widget restarts', async ({ page }) => {
  await page.goto('index.html');
  const result = await page.evaluate(() => {
    const img = new Image();
    img.src = 'pending.gif';
    document.body.appendChild(img);
    const current = window.AccessibleWebWidget.instance;
    current.pauseMotion(true);
    current.destroy();
    // A late event during a new session must not reach the old instance.
    let called = false;
    current.freezeGifImage = () => { called = true; };
    new window.AccessibleWebWidget().startAccessibleWebWidget();
    window.AccessibleWebWidget.instance.pauseMotion(true);
    img.dispatchEvent(new Event('load'));
    return called;
  });
  expect(result).toBe(false);
});

test('destroy before DOMContentLoaded removes the pending auto-start listener', async ({ page }) => {
  await trackWidgetListeners(page);
  await page.route('**/early-destroy.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script src="/dist/accessible-web-widget.js"></script>
      <script>
        AccessibleWebWidget.instance.destroy();
        window.listenerCount = window.__accListeners.size;
      </script>`
  }));
  await page.goto('early-destroy.html');
  expect(await page.evaluate(() => window.listenerCount)).toBe(0);
  await expect(page.locator('#acc-widget-host')).toHaveCount(0);
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test('destroy removes the pending developer mode load listener without a signal', async ({ page }) => {
  await trackWidgetListeners(page);
  await page.addInitScript(() => {
    window.axe = { run: async () => ({ violations: [] }) };
  });
  await page.route('**/dev-destroy.html*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><body><script data-acc-dev-tools src="/dist/accessible-web-widget.js"></script>
      <script>
        document.addEventListener('DOMContentLoaded', () => {
          window.loadListener = [...window.__accListeners].some(r => r.target === window && r.type === 'load');
          AccessibleWebWidget.instance.destroy();
          window.listenerCount = window.__accListeners.size;
        });
      </script>`
  }));
  await page.goto('dev-destroy.html?acc-dev');
  expect(await page.evaluate(() => window.loadListener)).toBe(true);
  expect(await page.evaluate(() => window.listenerCount)).toBe(0);
});

test('destroy after a second script load restores the original page styles', async ({ page }) => {
  await page.route('**/double-widget.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html style="--acc-primary-color: red !important; --acc-page: green">
      <body><script src="/dist/accessible-web-widget.js"></script>
      <script src="/dist/accessible-web-widget.js"></script></body></html>`
  }));
  await page.goto('double-widget.html');
  await expect(page.locator('#acc-widget-host')).toHaveCount(1);
  const restored = await page.evaluate(() => {
    window.AccessibleWebWidget.instance.destroy();
    const style = document.documentElement.style;
    return {
      sheets: document.adoptedStyleSheets.length,
      color: style.getPropertyValue('--acc-primary-color'),
      priority: style.getPropertyPriority('--acc-primary-color'),
      page: style.getPropertyValue('--acc-page')
    };
  });
  expect(restored).toEqual({ sheets: 0, color: 'red', priority: 'important', page: 'green' });
});
