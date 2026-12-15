// Theme options a site passes, and the CSS variables they become. Kept
// free of DOM and CSS imports so the unit tests can load it.

export const THEME_OPTION_KEYS = [
  'primaryColor',
  'primaryColorLight',
  'primaryColorDark',
  'backgroundColor',
  'textColor',
  'textColorInverted',
  'fontFamily',
  'cardBackground',
  'borderColor',
  'focusRingColor',
  'hoverColor',
  'activeColor',
  'borderRadius',
  'buttonBorderRadius',
  'headerHeight',
  'focusBorderWidth',
  'focusOutlineOffset',
  'zIndex',
  'menuPosition'
];

/**
 * The theme keys a site set, from `options.theme` or the options
 * themselves (which win). Strings are trimmed; empty, null and undefined
 * values are left out, so the default stays.
 * @param {Record<string, any>} options
 * @returns {Record<string, any>}
 */
export function readThemeOptions(options) {
  if (!options || typeof options !== 'object') return {};
  const merged = {
    ...(options.theme && typeof options.theme === 'object' ? options.theme : {}),
    ...options
  };
  const overrides = {};
  THEME_OPTION_KEYS.forEach((key) => {
    const value = merged[key];
    if (value === undefined || value === null) return;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) overrides[key] = trimmed;
      return;
    }
    overrides[key] = value;
  });
  return overrides;
}

/**
 * The CSS variables for a theme. A key the theme leaves unset becomes an
 * empty string, which removes the variable, so the stylesheet's own
 * fallback applies; anything else would be written out as the text
 * "undefined".
 * @param {Record<string, any>} theme
 * @returns {Record<string, string>}
 */
export function themeVariables(theme) {
  const vars = {
    '--acc-primary-color': theme.primaryColor,
    '--acc-primary-color-light': theme.primaryColorLight,
    '--acc-primary-color-dark': theme.primaryColorDark,
    '--acc-bg-color': theme.backgroundColor,
    '--acc-text-color': theme.textColor,
    '--acc-text-color-inverted': theme.textColorInverted,
    '--acc-font-family': theme.fontFamily,
    '--acc-card-bg': theme.cardBackground,
    '--acc-border-color': theme.borderColor,
    '--acc-focus-ring-color': theme.focusRingColor,
    '--acc-hover-color': theme.hoverColor,
    '--acc-active-color': theme.activeColor,
    '--acc-border-radius': theme.borderRadius,
    '--acc-button-border-radius': theme.buttonBorderRadius,
    '--acc-header-height': theme.headerHeight,
    '--acc-focus-outline-width': theme.focusBorderWidth,
    '--acc-focus-outline-offset': theme.focusOutlineOffset,
    '--acc-widget-z-index': theme.zIndex,
    '--acc-button-size': theme.buttonSize
  };
  return Object.fromEntries(Object.entries(vars).map(([name, value]) => [
    name,
    value === undefined || value === null ? '' : String(value)
  ]));
}
