/** @typedef {import('../index.js').default} AccessibleWebWidget */

import { WIDGET_THEME } from '../constants/theme.js';
import { smartContrastMethods as sc } from './smart-contrast.js';

// The widget does no colour calculations on a site's theme: the site's
// colour pairs are used as given. It only says so in the console when a
// pair it draws text or icons with is too weak, or a colour cannot be
// read at all, so the site owner sees it while setting the theme up.

// Each pair the widget draws, and the WCAG AA minimum it must meet. The
// header text and the launcher icon share one pair; text needs 4.5:1
// (1.4.3), which also covers the icon's 3:1 (1.4.11).
export const THEME_CONTRAST_PAIRS = [
  { fg: 'textColorInverted', bg: 'primaryColor', min: 4.5, use: 'the header text and the launcher icon' },
  { fg: 'activeColor', bg: 'cardBackground', min: 4.5, use: 'the labels and icons of options that are on' },
  { fg: 'textColor', bg: 'cardBackground', min: 4.5, use: 'the option labels' },
  { fg: 'textColor', bg: 'backgroundColor', min: 4.5, use: 'the text on the panel background' }
];

export const THEME_COLOR_KEYS = [...new Set(THEME_CONTRAST_PAIRS.flatMap(({ fg, bg }) => [fg, bg]))];

// Theme keys that may be left empty, and the key whose colour is drawn
// in their place (as the stylesheet's var() fallback does).
export const THEME_COLOR_FALLBACKS = { activeColor: 'primaryColor' };

/**
 * The pairs that fall short. `colors` maps a theme key to its colour as
 * {r, g, b, a}; a key that is missing or see-through is skipped, since its
 * real background is unknown.
 * @param {Record<string, {r: number, g: number, b: number, a?: number} | null | undefined>} colors
 */
export function findThemeContrastProblems(colors) {
  colors = { ...colors };
  Object.entries(THEME_COLOR_FALLBACKS).forEach(([key, fallback]) => {
    if (!colors[key]) colors[key] = colors[fallback];
  });
  const solid = (color) => color && (color.a === undefined || color.a >= 1);
  return THEME_CONTRAST_PAIRS
    .filter(({ fg, bg }) => solid(colors[fg]) && solid(colors[bg]))
    .map((pair) => ({ ...pair, ratio: sc.colorContrast(colors[pair.fg], colors[pair.bg]) }))
    .filter(({ ratio, min }) => ratio < min);
}

/** @type {{ [methodName: string]: (this: AccessibleWebWidget, ...args: any[]) => any }} */
export const themeContrastMethods = {

  // Runs once, at start-up. A theme colour the browser cannot read is put
  // back to the default (a custom property would otherwise hold the bad
  // text, and the parts drawn with it would lose their colour); a pair
  // that is too weak is only reported. Returns the keys it reset.
  checkThemeContrast(defaults = WIDGET_THEME) {
    if (typeof document === 'undefined' || !document.body) return [];
    const theme = this.widgetTheme || {};
    // The default theme passes; only a site's own colours are checked.
    if (THEME_COLOR_KEYS.every((key) => theme[key] === defaults[key])) return [];

    const probe = document.createElement('span');
    probe.hidden = true;
    document.body.appendChild(probe);
    const colors = {};
    const reset = [];
    try {
      THEME_COLOR_KEYS.forEach((key) => {
        const value = theme[key];
        if (key in THEME_COLOR_FALLBACKS && !value) return;
        probe.style.color = '';
        probe.style.color = typeof value === 'string' ? value : '';
        if (!probe.style.color) {
          console.warn(`AccessibleWebWidget: theme ${key} "${value}" is not a CSS colour; the default ${defaults[key]} is used.`);
          theme[key] = defaults[key];
          reset.push(key);
          if (!defaults[key]) return;
          probe.style.color = defaults[key];
        }
        // The browser resolves any colour format to rgb(); one in another
        // colour space comes back unparsed and is not measured.
        colors[key] = sc.parseCssColor(getComputedStyle(probe).color);
      });
    } finally {
      probe.remove();
    }
    if (reset.length && typeof this.applyThemeVariables === 'function') this.applyThemeVariables();

    findThemeContrastProblems(colors).forEach(({ fg, bg, ratio, min, use }) => {
      // An empty key is drawn in its fallback's colour; name the colour
      // that is actually used, and the key that would change it.
      const fallback = !theme[fg] && THEME_COLOR_FALLBACKS[fg];
      const shown = fallback ? `${fallback} "${theme[fallback]}" (${fg} is not set)` : `${fg} "${theme[fg]}"`;
      console.warn(
        `AccessibleWebWidget: theme ${shown} on ${bg} "${theme[bg]}" has a contrast of ` +
        `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1; ${use} need at least ${min}:1 (WCAG AA).` +
        (fallback ? ` Set ${fg} to a colour that does.` : '')
      );
    });
    return reset;
  }
};
