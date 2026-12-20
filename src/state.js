/** @typedef {import('./index.js').default} AccessibleWebWidget */

/** @type {{ [methodName: string]: (this: AccessibleWebWidget, ...args: any[]) => any }} */
export const stateMethods = {

  storageAvailable() {
      try {
        const test = '__test__';
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return true;
      } catch {
        return false;
      }
    },

  fetchCookie(name) {
      const cookieName = name + "=";
      try {
        const match = document.cookie.split(';')
          .map(c => c.trim())
          .find(c => c.startsWith(cookieName));
        if (!match) return "{}";
        return decodeURIComponent(match.substring(cookieName.length)) || "{}";
      } catch (e) {
        console.warn('Error reading cookie:', e);
        return "{}";
      }
    },

  storeCookie(name, value, days) {
      try {
        const d = new Date();
        d.setTime(d.getTime() + (days * 24 * 60 * 60 * 1000));
        const expires = "expires=" + d.toUTCString();
        const isSecure = window.location.protocol === 'https:';
        document.cookie = name + "=" + encodeURIComponent(value) + ";" + expires + ";path=/;SameSite=Strict" + (isSecure ? ";Secure" : "");
      } catch (e) {
        console.warn('Error setting cookie:', e);
      }
    },

  getSavedLanguage() {
      try {
        const config = JSON.parse(this.fetchSavedConfig());
        if (config.lang) return config.lang;
      } catch {
        // Ignore parsing errors
      }
      return null;
    },

  // A language counts as user-selected when picked in the widget's language
  // menu (langUserSelected: true). Auto-saves stamp the flag false so they
  // never outrank the embed config or <html lang>. Pre-1.4.0 configs saved
  // lang with no flag at all, and under the old semantics the saved value
  // always won — so a missing flag also counts as user-selected, otherwise
  // upgrading would switch languages on returning visitors.
  getUserSelectedLanguage() {
      try {
        const config = JSON.parse(this.fetchSavedConfig());
        if (config.lang && config.langUserSelected !== false) return config.lang;
      } catch {
        // Ignore parsing errors
      }
      return null;
    },

  getBrowserLanguage() {
      if (typeof navigator === 'undefined') return 'en';
  
      const supportedCodes = this.supportedLanguages.map(lang => lang.code);
  
      // Get browser languages (navigator.languages is an array, navigator.language is a string)
      const browserLanguages = navigator.languages
        ? [...navigator.languages]
        : [navigator.language || navigator.userLanguage || 'en'];
  
      for (const browserLang of browserLanguages) {
        // Extract the primary language code (e.g., 'en-US' -> 'en')
        const primaryCode = browserLang.split('-')[0].toLowerCase();
  
        if (supportedCodes.includes(primaryCode)) {
          return primaryCode;
        }
      }
  
      // Default to English if no supported language found
      return 'en';
    },

  getDefaultLanguage() {
      // Priority: 1. Saved language, 2. Browser language, 3. English
      const savedLang = this.getSavedLanguage();
      if (savedLang) {
        const supportedCodes = this.supportedLanguages.map(lang => lang.code);
        if (supportedCodes.includes(savedLang)) {
          return savedLang;
        }
      }
      return this.getBrowserLanguage();
    },

  // Map a configured language tag to a supported dictionary code: exact
  // match first, then the primary subtag ('pt-BR' → 'pt'). 'auto' or
  // unsupported tags fall back to the saved/browser language.
  resolveSupportedLanguage(code) {
      const supportedCodes = this.supportedLanguages.map(lang => lang.code);
      const raw = String(code || '').trim();
      if (raw && raw.toLowerCase() !== 'auto') {
        if (supportedCodes.includes(raw)) return raw;
        const primary = raw.split(/[_-]/)[0].toLowerCase();
        if (supportedCodes.includes(primary)) return primary;
      }
      return this.getDefaultLanguage();
    },

  // Developer mode needs two keys. The site owner allows it (devTools: true
  // or data-acc-dev-tools on the script tag), and the developer asks for it
  // on this visit (?acc-dev). The URL alone is visitor-controlled, so it
  // must never be enough to load the audit engine on someone's site.
  isDevToolsAllowed() {
      const value = this.options?.devTools;
      if (value === true) return true;
      return typeof value === 'string' && value.trim().toLowerCase() === 'true';
    },

  isDevToolsRequested() {
      if (typeof window === 'undefined') return false;
      try {
        const urlParams = new URLSearchParams(window.location.search);
        if (!urlParams.has('acc-dev')) return false;
        return urlParams.get('acc-dev').trim().toLowerCase() !== 'false';
      } catch {
        return false;
      }
    },

  isDevMode() {
      return this.isDevToolsAllowed() && this.isDevToolsRequested();
    },

  getDataAttributeOptions() {
      const options = {};
      if (typeof document === 'undefined') return options;
  
      const attributes = ['lang', 'position', 'offset', 'size', 'icon', 'nonce', 'hide-button', 'dev-tools', 'save-after-choice', 'cookie-fallback'];
      const scriptOnlyAttributes = ['dev-tools', 'save-after-choice', 'cookie-fallback'];
  
      const assignValue = (key, value) => {
        if (value === null || typeof value === 'undefined') return;
        // data-acc-dev-tools works as a bare attribute, so '' means on.
        if (value === '' && key !== 'dev-tools') return;
        switch (key) {
          case 'lang': {
            const lang = String(value).trim();
            if (lang) options.lang = lang;
            break;
          }
          case 'position': {
            const position = String(value).trim();
            if (position) options.position = position;
            break;
          }
          case 'offset': {
            const normalized = this.normalizeOffset(value);
            if (normalized) options.offset = normalized;
            break;
          }
          case 'size': {
            const normalizedSize = this.normalizeButtonSize(value);
            if (normalizedSize) options.size = normalizedSize;
            break;
          }
          case 'icon': {
            const icon = String(value).trim();
            if (icon) options.icon = icon;
            break;
          }
          case 'nonce': {
            const nonce = String(value).trim();
            if (nonce) options.nonce = nonce;
            break;
          }
          case 'hide-button': {
            options.hideButton = String(value).trim().toLowerCase() !== 'false';
            break;
          }
          case 'dev-tools': {
            options.devTools = String(value).trim().toLowerCase() !== 'false';
            break;
          }
          case 'save-after-choice': {
            options.saveAfterChoice = String(value).trim().toLowerCase() !== 'false';
            break;
          }
          case 'cookie-fallback': {
            options.cookieFallback = String(value).trim().toLowerCase() !== 'false';
            break;
          }
          default:
            break;
        }
      };
  
      const inspectElement = (el) => {
        if (!el) return;
        attributes.forEach(key => {
          const attrName = `data-acc-${key}`;
          const attrValue = el.getAttribute ? el.getAttribute(attrName) : null;
          assignValue(key, attrValue);
        });
      };
  
      const scriptCandidates = [];
      if (document.currentScript) {
        scriptCandidates.push(document.currentScript);
      }
      document.querySelectorAll('script[data-acc-lang],script[data-acc-position],script[data-acc-offset],script[data-acc-size],script[data-acc-icon],script[data-acc-nonce],script[data-acc-hide-button],script[data-acc-dev-tools],script[data-acc-save-after-choice],script[data-acc-cookie-fallback]').forEach(script => {
        if (!scriptCandidates.includes(script)) {
          scriptCandidates.push(script);
        }
      });
      scriptCandidates.forEach(inspectElement);
  
      attributes.forEach(key => {
        // These keys only count on a script tag, never on page markup, so
        // content on the page can't turn dev tools on or the privacy
        // settings off.
        if (scriptOnlyAttributes.includes(key)) return;
        if (options[key] !== undefined) return;
        const el = document.querySelector(`[data-acc-${key}]`);
        if (el) {
          assignValue(key, el.getAttribute(`data-acc-${key}`));
        }
      });
  
      return options;
    },

  normalizeOffset(value) {
      if (!value && value !== 0) return undefined;
      let parts;
      if (Array.isArray(value)) {
        parts = value;
      } else if (typeof value === 'string') {
        parts = value.split(/[, ]+/);
      } else {
        parts = [value];
      }
      const parsed = parts
        .map(part => {
          const number = Number(part);
          return Number.isFinite(number) ? Math.round(number) : null;
        })
        .filter(number => number !== null);
  
      if (!parsed.length) return undefined;
      if (parsed.length === 1) parsed.push(parsed[0]);
      return [parsed[0], parsed[1] !== undefined ? parsed[1] : parsed[0]];
    },

  normalizeButtonSize(value) {
      const fallback = this.widgetTheme?.buttonSize || '48px';
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `${Math.max(24, Math.round(value))}px`;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return fallback;
        if (/^\d+(\.\d+)?(px|em|rem|%)$/i.test(trimmed)) {
          return trimmed;
        }
        const numeric = Number(trimmed);
        if (Number.isFinite(numeric)) {
          return `${Math.max(24, Math.round(numeric))}px`;
        }
        return trimmed;
      }
      return fallback;
    },


  isSystemControlledPreference(key) {
      const systemDefaults = this.widgetConfig?.systemDefaults || {};
      return Object.prototype.hasOwnProperty.call(systemDefaults, key);
    },

  hasExplicitStatePreference(key) {
      const states = this.widgetConfig?.states || {};
      if (!Object.prototype.hasOwnProperty.call(states, key)) {
        return false;
      }
      return !this.isSystemControlledPreference(key);
    },


  updateState(payload, options = {}) {
      const source = options.source || 'user';
      const previousStates = this.widgetConfig.states || {};
      const previousSystemDefaults = this.widgetConfig.systemDefaults || {};
      const nextStates = { ...previousStates, ...payload };
      const nextSystemDefaults = { ...previousSystemDefaults };
      const keys = Object.keys(payload || {});

      if (source === 'system') {
        keys.forEach((key) => {
          nextSystemDefaults[key] = payload[key];
        });
      } else {
        keys.forEach((key) => {
          if (Object.prototype.hasOwnProperty.call(nextSystemDefaults, key)) {
            delete nextSystemDefaults[key];
          }
        });
      }

      const updatedConfig = { ...this.widgetConfig, states: nextStates, systemDefaults: nextSystemDefaults };
      this.saveConfig(updatedConfig);
      return updatedConfig;
    },

  // Return keys to "no preference": unlike writing an explicit false via
  // updateState, this lets system defaults (prefers-reduced-motion,
  // prefers-contrast) re-apply afterwards.
  clearStates(keys) {
      const nextStates = { ...(this.widgetConfig.states || {}) };
      const nextSystemDefaults = { ...(this.widgetConfig.systemDefaults || {}) };
      (keys || []).forEach((key) => {
        delete nextStates[key];
        delete nextSystemDefaults[key];
      });
      const updatedConfig = { ...this.widgetConfig, states: nextStates, systemDefaults: nextSystemDefaults };
      this.saveConfig(updatedConfig);
      return updatedConfig;
    },

  saveConfig(newConfig) {
      this.widgetConfig = { ...this.widgetConfig, ...newConfig };
      if (this.options?.saveAfterChoice === true && !this.hasVisitorChoices(this.widgetConfig)) {
        this.removeSavedConfig();
        return;
      }
      const value = JSON.stringify(this.widgetConfig);
      if (this.storageAvailable()) {
        try {
          localStorage.setItem(this.cookieKey, value);
          return;
        } catch {
          // Quota exceeded: fall back to the cookie below.
        }
      }
      if (!this.usesCookieFallback()) return;
      this.storeCookie(this.cookieKey, value, 365);
      // localStorage is read first on the next load, so a copy it still
      // holds from before would win over the value just put in the cookie.
      // Once the cookie has the new value, remove that copy; removing works
      // even when the quota is full. Without the cookie it stays, since it
      // is then the only saved copy of the visitor's settings.
      if (this.fetchCookie(this.cookieKey) === value) {
        try {
          localStorage.removeItem(this.cookieKey);
        } catch {
          // Blocked: nothing is saved in it.
        }
      }
    },

  removeSavedConfig() {
      try {
        window.localStorage.removeItem(this.cookieKey);
      } catch {
        // Storage is blocked, so nothing is saved in it.
      }
      this.removeSavedCookie();
    },

  retrieveState(key) {
      return this.widgetConfig.states ? this.widgetConfig.states[key] : undefined;
    },

  loadConfig(cache = true) {
      if (cache) return this.widgetConfig;
      const savedConfig = this.fetchSavedConfig();
      if (savedConfig) {
        try {
          this.widgetConfig = JSON.parse(savedConfig);
        } catch (e) {
          console.warn('Error parsing config:', e);
          this.widgetConfig = {};
        }
      }
      return this.widgetConfig;
    },

  fetchSavedConfig() {
      if (this.options?.saveAfterChoice === true) {
        // Read without storageAvailable(): its test write would store something
        // on the device before the visitor has chosen anything. Where storage
        // is blocked, getItem throws just as setItem does.
        try {
          const stored = localStorage.getItem(this.cookieKey);
          if (stored) return stored;
        } catch {
          // Blocked: try the cookie below.
        }
      } else if (this.storageAvailable()) {
        try {
          const stored = localStorage.getItem(this.cookieKey);
          if (stored) return stored;
        } catch (e) {
          console.warn('localStorage failed, falling back to cookies:', e);
        }
      }
      if (!this.usesCookieFallback()) return "{}";
      const cookieVal = this.fetchCookie(this.cookieKey);
      return cookieVal && cookieVal !== "" ? cookieVal : "{}";
    },

  usesCookieFallback() {
      return this.options?.cookieFallback !== false;
    },

  // Expires the settings cookie, writing nothing when there is none.
  removeSavedCookie() {
      try {
        const prefix = this.cookieKey + "=";
        if (!document.cookie.split(';').some(c => c.trim().startsWith(prefix))) return;
      } catch {
        return;
      }
      this.storeCookie(this.cookieKey, "", -1);
    },

  // With cookieFallback: false, a cookie from earlier visits is removed.
  removeUnwantedCookie() {
      if (!this.usesCookieFallback()) this.removeSavedCookie();
    },

  // With saveAfterChoice, nothing is saved until the visitor has chosen
  // something. The language and the system preferences are worked out again on
  // every page, so they don't count, and a visit where nothing was changed
  // leaves nothing behind.
  hasVisitorChoices(config) {
      const systemDefaults = config.systemDefaults || {};
      const chosenStates = Object.keys(config.states || {})
        .filter((key) => !Object.prototype.hasOwnProperty.call(systemDefaults, key));
      return chosenStates.length > 0 ||
        config.langUserSelected === true ||
        Boolean(config.launcherSide) ||
        Number(config.launcherHiddenUntil) > 0 ||
        Object.keys(config.profileSnapshots || {}).length > 0;
    },


};
