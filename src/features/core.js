/** @typedef {import('../index.js').default} AccessibleWebWidget */

import { READABLE_FONT_FACES } from '../constants/remote-defaults.js';

const SYSTEM_PREFERS_REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const SYSTEM_PREFERS_CONTRAST = '(prefers-contrast: more)';
const SMIL_ANIMATIONS = 'animate, animateMotion, animateTransform, animateColor, set';

/** @type {{ [methodName: string]: (this: AccessibleWebWidget, ...args: any[]) => any }} */
export const coreFeatureMethods = {

  ensureSkipLink() {
      if (typeof document === 'undefined') return null;
      if (this.skipLinkElement && document.body.contains(this.skipLinkElement)) {
        this.updateSkipLinkLabel();
        return this.skipLinkElement;
      }
      const existing = document.getElementById('acc-skip-link');
      if (existing) {
        this.skipLinkElement = existing;
        if (!existing.getAttribute('data-acc-text')) {
          existing.setAttribute('data-acc-text', 'Skip to accessibility menu');
        }
        this.updateSkipLinkLabel();
        return existing;
      }
  
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'acc-skip-link';
      button.className = 'acc-skip-link';
      button.setAttribute('tabindex', '0');
      button.setAttribute('data-acc-text', 'Skip to accessibility menu');
      button.setAttribute('aria-label', this.translate('Skip to accessibility menu'));
      button.textContent = this.translate('Skip to accessibility menu');
  
      button.addEventListener('click', (event) => {
        event.preventDefault();
        // open() creates the menu on demand and focuses the dialog, so this
        // works whether or not the floating button exists (hideButton).
        if (!this.isMenuOpen()) {
          this.open();
          return;
        }
        const targetMenu = this.activeMenuContainer || this.menuContainer;
        if (!targetMenu) return;
        const focusables = this.getFocusableElements(targetMenu);
        if (focusables.length) {
          focusables[0].focus();
        }
      });
  
      document.body.insertBefore(button, document.body.firstChild);
      this.skipLinkElement = button;
      return button;
    },

  updateSkipLinkLabel() {
      if (!this.skipLinkElement) return;
      const key = this.skipLinkElement.getAttribute('data-acc-text') || 'Skip to accessibility menu';
      const label = this.translate(key);
      this.skipLinkElement.textContent = label;
      this.skipLinkElement.setAttribute('aria-label', label);
    },

  shouldSkipScaling(element) {
      return element.closest('.acc-menu, .acc-container, .acc-widget');
    },

  collectDirectTextParents(rootElement = document.body) {
      const directTextParents = new Set();
      if (typeof document === 'undefined' || typeof NodeFilter === 'undefined') {
        return directTextParents;
      }

      const root = rootElement instanceof Element ? rootElement : document.body;
      if (!root) return directTextParents;

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          if (!node || !node.textContent || !node.textContent.trim()) {
            return NodeFilter.FILTER_REJECT;
          }
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (this.shouldSkipScaling(parent)) return NodeFilter.FILTER_REJECT;
          if (parent.closest('script,style,noscript,textarea,pre,code,svg')) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.matches(this.textScaleSelectors)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      let currentNode = walker.nextNode();
      while (currentNode) {
        const parent = currentNode.parentElement;
        if (parent) {
          directTextParents.add(parent);
        }
        currentNode = walker.nextNode();
      }

      return directTextParents;
    },

  isScalableElement(element) {
      return (
        element instanceof Element &&
        !this.shouldSkipScaling(element) &&
        !element.classList.contains('material-icons') &&
        !element.classList.contains('fa')
      );
    },

  recordBaseSize(element) {
      const baseAttr = 'data-acc-baseSize';
      if (!this.isScalableElement(element) || element.hasAttribute(baseAttr)) {
        return;
      }
      const computedSize = parseFloat(window.getComputedStyle(element).fontSize);
      if (Number.isNaN(computedSize) || computedSize <= 0) {
        return;
      }
      // A size the page wrote on the element itself is put back when
      // Font Size goes off.
      const inlineSize = element.style.getPropertyValue('font-size');
      if (inlineSize) {
        if (!this.textScaleInlineSizes) this.textScaleInlineSizes = new WeakMap();
        this.textScaleInlineSizes.set(element, {
          value: inlineSize,
          priority: element.style.getPropertyPriority('font-size')
        });
      }
      element.setAttribute(baseAttr, String(computedSize));
    },

  // Records bases for elements that have none yet. One inserted under an
  // already-scaled element would inherit that scaled size and record it as
  // its base, scaling twice (#28), so the scaled ancestors are pinned back
  // to their recorded bases while measuring and restored afterwards. It
  // all runs in one task, so nothing paints in between.
  recordBaseSizes(elements) {
      const unrecorded = [];
      elements.forEach((element) => {
        if (this.isScalableElement(element) && !element.hasAttribute('data-acc-baseSize')) {
          unrecorded.push(element);
        }
      });
      if (!unrecorded.length) return;

      const visited = new Set();
      const scaledAncestors = [];
      unrecorded.forEach((element) => {
        for (let node = element.parentElement; node && !visited.has(node); node = node.parentElement) {
          visited.add(node);
          if (node.hasAttribute('data-acc-baseSize') && node.style.fontSize) {
            scaledAncestors.push({ node, scaledSize: node.style.fontSize });
          }
        }
      });

      scaledAncestors.forEach(({ node }) => {
        node.style.setProperty('font-size', `${node.getAttribute('data-acc-baseSize')}px`, 'important');
      });
      unrecorded.forEach((element) => this.recordBaseSize(element));
      scaledAncestors.forEach(({ node, scaledSize }) => {
        node.style.setProperty('font-size', scaledSize, 'important');
      });
    },

  applyScaleToElement(element, multiplier) {
      if (!this.isScalableElement(element)) {
        return;
      }
      this.recordBaseSize(element);
      const baseSize = parseFloat(element.getAttribute('data-acc-baseSize'));
      if (Number.isNaN(baseSize) || baseSize <= 0) {
        return;
      }
      // Important, so a page rule (or Simplify Layout) that is important
      // too cannot hold the text at its old size.
      element.style.setProperty('font-size', `${baseSize * multiplier}px`, 'important');
    },

  // Take Font Size off every element and give back the size each had.
  clearTextScale() {
      document.querySelectorAll('[data-acc-baseSize]').forEach((element) => {
        if (this.shouldSkipScaling(element)) return;
        const previous = this.textScaleInlineSizes && this.textScaleInlineSizes.get(element);
        // Removed first: writing a plain value over an important one
        // leaves some browsers treating it as important still.
        element.style.removeProperty('font-size');
        if (previous) {
          element.style.setProperty('font-size', previous.value, previous.priority);
          this.textScaleInlineSizes.delete(element);
        }
        element.removeAttribute('data-acc-baseSize');
      });
    },

  ensureTextScaleObserver() {
      if (this.textScaleObserver || !document.body) return;
      this.textScaleObserver = new MutationObserver((mutations) => {
        if (Math.abs(this.currentTextScaleMultiplier - 1) < 0.001) {
          return;
        }
        const pending = new Set();
        mutations.forEach(mutation => {
          mutation.addedNodes.forEach(node => {
            if (!(node instanceof Element)) return;
            if (node.matches && node.matches(this.textScaleSelectors)) {
              pending.add(node);
            }
            node.querySelectorAll?.(this.textScaleSelectors).forEach(el => pending.add(el));
            this.collectDirectTextParents(node).forEach(el => pending.add(el));
          });
        });
        if (!pending.size) return;
        this.recordBaseSizes(pending);
        pending.forEach(el => this.applyScaleToElement(el, this.currentTextScaleMultiplier));
      });
      this.textScaleObserver.observe(document.body, { childList: true, subtree: true });
    },

  disconnectTextScaleObserver() {
      if (!this.textScaleObserver) return;
      this.textScaleObserver.disconnect();
      this.textScaleObserver = null;
    },

  scaleText(multiply = 1) {
      try {
        const numericMultiply = Number(multiply);
        const resolvedMultiply = Number.isFinite(numericMultiply) && numericMultiply > 0 ? numericMultiply : 1;
        const isDefaultScale = Math.abs(resolvedMultiply - 1) < 0.001;
        this.currentTextScaleMultiplier = resolvedMultiply;
        if (!isDefaultScale) {
          // Simplify Layout gives the text other sizes. Sizes measured
          // under the other layout are stale, so measure again.
          const layout = document.body.classList.contains('acc-simple-layout-enabled') ? 'simple' : 'page';
          if (this.textScaleLayout && this.textScaleLayout !== layout) this.clearTextScale();
          this.textScaleLayout = layout;
          this.ensureTextScaleObserver();
          const elements = document.querySelectorAll(this.textScaleSelectors);
          const directParents = this.collectDirectTextParents(document.body);
          const allTargets = new Set([...elements, ...directParents]);
          this.recordBaseSizes(allTargets);
          allTargets.forEach(el => this.applyScaleToElement(el, resolvedMultiply));
        } else {
          this.disconnectTextScaleObserver();
          this.textScaleLayout = null;
          this.clearTextScale();
        }
      } catch (e) {
        console.warn('Error scaling text:', e);
      }
    },

  // Snap a persisted text-scale multiplier to a Font Size level, or 1 when
  // off. Values saved by the old slider (any multiplier, or a percent above
  // 10) land on the nearest level; anything at or below 100% is off.
  resolveTextScale(value) {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return 1;
      const multiplier = numeric > 10 ? numeric / 100 : numeric;
      if (multiplier <= 1) return 1;
      return (this.textScaleLevels || []).reduce((nearest, level) => (
        Math.abs(level - multiplier) < Math.abs(nearest - multiplier) ? level : nearest
      ), 1);
    },

  // Index of the active Font Size level, -1 when off.
  getTextScaleLevel(value) {
      return (this.textScaleLevels || []).indexOf(this.resolveTextScale(value));
    },

  enableBoldText(enable = false) {
      const contentSelector = [
        '*',
        ':not(.material-icons)',
        ':not(.material-icons-outlined)',
        ':not(.material-icons-round)',
        ':not(.material-symbols-outlined)',
        ':not(.material-symbols-rounded)',
        ':not(.fa)',
        ':not(.fas)',
        ':not(.far)',
        ':not(.fab)',
        ':not(.fa-solid)',
        ':not(.fa-regular)',
        ':not(.fa-brands)',
        ':not(.glyphicon)',
        ':not(.icon)',
        ':not(.icons)',
        ':not([class*="icon-"])',
        ':not([data-icon])',
        // The widget's own dialogs keep their own type.
        ':not(.acc-report-panel)',
        ':not(.acc-report-panel *)'
      ].join('');
      const config = {
        id: "bold-text",
        selector: "body",
        childrenSelector: [contentSelector],
        styles: { 'font-weight': '700' },
        css: `
          input::placeholder, textarea::placeholder {
            font-weight: 700 !important;
          }
        `
      };
      this.applyToolStyle({ ...config, enable });
    },

  // Map a persisted level state to one of the feature's levels, or null
  // when off. Legacy configs stored true, which is the first level; any
  // other number lands on the nearest level.
  resolveSpacingLevel(levels, value) {
      if (!Array.isArray(levels) || !levels.length) return null;
      if (value === true) return levels[0];
      const numeric = Number(value);
      if (!value || !Number.isFinite(numeric) || numeric <= 0) return null;
      return levels.reduce((nearest, level) => (
        Math.abs(level - numeric) < Math.abs(nearest - numeric) ? level : nearest
      ), levels[0]);
    },

  // Index of the active level, -1 when off.
  getLetterSpacingLevel(value) {
      return (this.letterSpacingLevels || []).indexOf(this.resolveSpacingLevel(this.letterSpacingLevels, value));
    },

  getLineSpacingLevel(value) {
      return (this.lineSpacingLevels || []).indexOf(this.resolveSpacingLevel(this.lineSpacingLevels, value));
    },

  adjustLetterSpacing(value = false) {
      const level = this.resolveSpacingLevel(this.letterSpacingLevels, value);
      const X = ':not(.material-icons):not(.acc-container):not(.acc-container *)';
      const round = (number) => Math.round(number * 100) / 100;
      // ":root" makes these rules outrank Simplify Layout's own spacing,
      // whichever of the two was switched on first.
      const config = {
        id: "letter-spacing",
        css: level ? `
          html.acc-letter-spacing:root, html.acc-letter-spacing:root *${X} {
            letter-spacing: ${round(0.12 * level)}em !important;
            word-spacing: ${round(0.16 * level)}em !important;
          }
        ` : ''
      };
      this.applyToolStyle({ ...config, enable: !!level });
    },

  adjustLineSpacing(value = false) {
      const level = this.resolveSpacingLevel(this.lineSpacingLevels, value);
      const X = ':not(.material-icons):not(.acc-container):not(.acc-container *)';
      const headings = (this.targetSelectors.HEADERS || []).join(',');
      const round = (number) => Math.round(number * 1000) / 1000;
      const config = {
        id: "line-spacing",
        css: level ? `
          html.acc-line-spacing:root, html.acc-line-spacing:root *${X} {
            line-height: ${level} !important;
          }
          html.acc-line-spacing:root :where(${headings})${X},
          html.acc-line-spacing:root :where(${headings})${X} * {
            line-height: ${round(level * 0.75)} !important;
          }
        ` : ''
      };
      this.applyToolStyle({ ...config, enable: !!level });
    },

  enableLargePointer(enable = false) {
      const config = {
        id: "large-pointer",
        selector: "body",
        childrenSelector: ['*'],
        styles: {
          'cursor': `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='98px' height='98px' viewBox='0 0 48 48'%3E%3Cpath fill='%23FFFFFF' d='M27.8 39.7c-.1 0-.2 0-.4-.1s-.4-.3-.6-.5l-3.7-8.6-4.5 4.2c-.1.2-.3.3-.6.3-.1 0-.3 0-.4-.1-.3-.1-.6-.5-.6-.9V12c0-.4.2-.8.6-.9.1-.1.3-.1.4-.1.2 0 .5.1.7.3l16 15c.3.3.4.7.3 1.1-.1.4-.5.6-.9.7l-6.3.6 3.9 8.5c.1.2.1.5 0 .8-.1.2-.3.5-.5.6l-2.9 1.3c-.2-.2-.4-.2-.5-.2z'/%3E%3Cpath fill='%23212121' d='m18 12 16 15-7.7.7 4.5 9.8-2.9 1.3-4.3-9.9L18 34V12m0-2c-.3 0-.5.1-.8.2-.7.3-1.2 1-1.2 1.8v22c0 .8.5 1.5 1.2 1.8.3.2.6.2.8.2.5 0 1-.2 1.4-.5l3.4-3.2 3.1 7.3c.2.5.6.9 1.1 1.1.2.1.5.1.7.1.3 0 .5-.1.8-.2l2.9-1.3c.5-.2.9-.6 1.1-1.1.2-.5.2-1.1 0-1.5l-3.3-7.2 4.9-.4c.8-.1 1.5-.6 1.7-1.3.3-.7.1-1.6-.5-2.1l-16-15c-.3-.5-.8-.7-1.3-.7z'/%3E%3C/svg%3E") 40 15, auto`
        }
      };
      this.applyToolStyle({ ...config, enable });
    },

  highlightLinks(enable = false) {
    const config = {
      id: "highlight-links",
      selector: "html",
      childrenSelector: [
        "a[href]:not(.acc-menu a, .acc-widget a)",
        "summary.header__menu-item:not(.acc-menu summary, .acc-widget summary)",
        "summary.link:not(.acc-menu summary, .acc-widget summary)",
        "summary[role='button']:not(.acc-menu summary, .acc-widget summary)",
        "details > summary.list-menu__item:not(.acc-menu summary, .acc-widget summary)",
        ".header__menu-item[role='button']:not(.acc-menu *, .acc-widget *)"
      ],
      styles: { 'outline': `3px solid ${this.widgetTheme.primaryColor}`, 'outline-offset': '2px' }
    };
    this.applyToolStyle({ ...config, enable });
  },

  // Map a persisted readable-text state to a font choice. Legacy configs
  // stored a boolean (true = the old single dyslexia font).
  resolveReadableFontChoice(value) {
      const choices = this.readableFontChoices || [];
      if (value === true) return choices[0] || null;
      if (typeof value !== 'string') return null;
      return choices.find((choice) => choice.key === value) || null;
    },

  // Per-font self-hosting override: options.readableFontUrls = { dyslexic,
  // legible, lexend }, with dyslexiaFontUrl kept as the legacy alias for
  // the dyslexic entry. The WordPress build relies on this — its bundled
  // widget strips the default remote sources.
  getCustomReadableFontUrl(fontKey) {
      const urls = this.options?.readableFontUrls;
      let raw = (urls && typeof urls === 'object') ? urls[fontKey] : '';
      if (fontKey === 'dyslexic' && (typeof raw !== 'string' || !raw.trim())) {
        raw = this.options?.dyslexiaFontUrl;
      }
      if (typeof raw !== 'string') return '';
      const trimmed = raw.trim();
      return trimmed && !/["'()\\]/.test(trimmed) ? trimmed : '';
    },

  ensureReadableFontLoaded(fontKey = 'dyslexic') {
      if (!this.readableFontsLoaded) {
        this.readableFontsLoaded = new Set();
      }
      if (this.readableFontsLoaded.has(fontKey)) return;
      const styleId = `acc-font-${fontKey}`;
      if (this.hasStyle(styleId)) {
        this.readableFontsLoaded.add(fontKey);
        return;
      }
      const face = READABLE_FONT_FACES[fontKey];
      if (!face || !face.family) {
        this.readableFontsLoaded.add(fontKey);
        return;
      }
      let fontSrc = face.src || '';
      const customFontUrl = this.getCustomReadableFontUrl(fontKey);
      if (customFontUrl) fontSrc = `url("${customFontUrl}")`;
      if (!fontSrc) {
        // No font source available (WordPress build without a configured
        // URL): the choice falls back through its system font stack.
        this.readableFontsLoaded.add(fontKey);
        return;
      }
      // @font-face stays a real <style> element (nonce'd under CSP):
      // constructed-stylesheet @font-face support is still inconsistent.
      this.injectStyle(styleId, `
        @font-face {
          font-family: "${face.family}";
          src: ${fontSrc};
          font-display: swap;
        }
      `, { forceElement: true });
      this.readableFontsLoaded.add(fontKey);
    },

  // A promise that settles when the font file is in, or null when there
  // is nothing to wait for (already loaded, no font file, old browser).
  // A file that fails or takes over three seconds stops the wait, and
  // the font's system stand-ins show instead.
  whenReadableFontReady(fontKey) {
      const face = READABLE_FONT_FACES[fontKey];
      const fonts = typeof document !== 'undefined' ? document.fonts : null;
      if (!face || !face.family || !fonts || typeof fonts.load !== 'function') return null;
      if (!this.hasStyle(`acc-font-${fontKey}`)) return null;
      const font = `1em "${face.family}"`;
      try {
        if (typeof fonts.check === 'function' && fonts.check(font)) return null;
        return Promise.race([
          Promise.resolve(fonts.load(font)).catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 3000))
        ]);
      } catch {
        return null;
      }
    },

  enableReadableText(value = false) {
      const choice = this.resolveReadableFontChoice(value);
      const feature = this.multiLevelFeatures?.['readable-text'];
      if (feature) {
        feature.currentIndex = choice ? feature.values.indexOf(choice.key) : -1;
      }
      if (choice) {
        this.ensureReadableFontLoaded(choice.key);
      }
      const fontFamily = choice ? choice.family : '';
      const contentSelector = [
        '*',
        ':not(.material-icons)',
        ':not(.material-icons-outlined)',
        ':not(.material-icons-round)',
        ':not(.material-symbols-outlined)',
        ':not(.material-symbols-rounded)',
        ':not(.fa)',
        ':not(.fas)',
        ':not(.far)',
        ':not(.fab)',
        ':not(.fa-solid)',
        ':not(.fa-regular)',
        ':not(.fa-brands)',
        ':not(.glyphicon)',
        ':not(.icon)',
        ':not(.icons)',
        ':not([class*="icon-"])',
        ':not([data-icon])',
        // The widget's own dialogs keep their own type.
        ':not(.acc-report-panel)',
        ':not(.acc-report-panel *)'
      ].join('');
      const config = {
        id: "readable-text",
        selector: "body",
        childrenSelector: [contentSelector],
        styles: {
          'font-family': fontFamily
        },
        css: `
          input::placeholder, textarea::placeholder {
            font-family: ${fontFamily || 'inherit'} !important;
          }
        `
      };
      // The page changes type once: it keeps what it shows until the font
      // file is in. Switching at once would show the font's system
      // stand-in first and the font a moment later, two jumps for one
      // click. A later choice, or Reset, cancels a switch still waiting.
      const request = (this.readableFontRequest || 0) + 1;
      this.readableFontRequest = request;
      const apply = () => this.applyToolStyle({ ...config, enable: !!choice });
      const ready = choice ? this.whenReadableFontReady(choice.key) : null;
      if (!ready) {
        apply();
        return;
      }
      ready.then(() => {
        if (this.readableFontRequest === request) apply();
      });
    },

  /**
   * Stop Animations. CSS ends keyframe animations at once (on their last
   * frame) and makes transitions near-instant, on elements and on their
   * ::before/::after boxes, and resets CSS scroll-behavior on the root. Script
   * animations (Web Animations) are finished or, when endless, paused;
   * SVG SMIL, videos and GIFs are paused in the DOM. canvas and
   * requestAnimationFrame loops cannot be stopped.
   * @param {boolean} [enable]
   * @returns {void}
   */
  pauseMotion(enable = false) {
    const all = 'html.acc-pause-motion *';
    const config = {
      id: "pause-motion",
      // A 1ms transition, not "transition: none": the end state comes at
      // once, but transitionend still fires for page code waiting on it.
      css: `
        ${all}, ${all}::before, ${all}::after {
          transition-duration: .001s !important;
          transition-delay: 0s !important;
          animation-duration: .01s !important;
          animation-delay: 0s !important;
          animation-iteration-count: 1 !important;
          animation-fill-mode: forwards !important;
        }
        html.acc-pause-motion { scroll-behavior: auto !important; }
      `
    };
    this.applyToolStyle({ ...config, enable });
    // CSS only reaches transitions and keyframe animations; videos,
    // animated GIFs, Web Animations and SVG SMIL need DOM work. The
    // Seizure Safe profile bundles this feature, so flashing media has to
    // actually stop.
    this.setMediaMotionPaused(!!enable);
  },

  isMotionPauseActive() {
    return typeof document !== 'undefined' &&
      document.documentElement.classList.contains('acc-pause-motion');
  },

  pauseVideoElement(video) {
    if (!(video instanceof HTMLVideoElement)) return;
    if (video.closest('.acc-container')) return;
    try {
      if (!video.paused && !video.ended) {
        video.setAttribute('data-acc-motion-paused', 'true');
      }
      video.pause();
    } catch {
      // Ignore playback errors from detached or unsupported media.
    }
  },

  freezeGifImage(img) {
    if (!(img instanceof HTMLImageElement)) return;
    if (img.closest('.acc-container') || img.getAttribute('data-acc-gif-frozen')) return;
    const src = img.currentSrc || img.src || '';
    if (!/\.gif($|[?#])/i.test(src) && !/^data:image\/gif/i.test(src)) return;
    if (!img.complete || !img.naturalWidth) {
      if (this.pendingGifs.has(img)) return;
      const finish = (event) => {
        img.removeEventListener('load', finish);
        img.removeEventListener('error', finish);
        this.pendingGifs.delete(img);
        if (event?.type === 'load' && this.isMotionPauseActive()) this.freezeGifImage(img);
      };
      this.pendingGifs.set(img, finish);
      img.addEventListener('load', finish);
      img.addEventListener('error', finish);
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) return;
      // drawImage captures the GIF's current frame. Pixels are never read
      // back, so cross-origin GIFs work too (the canvas is merely tainted).
      context.drawImage(img, 0, 0);
      canvas.setAttribute('role', 'img');
      const alt = img.getAttribute('alt');
      if (alt) canvas.setAttribute('aria-label', alt);
      const rect = img.getBoundingClientRect();
      if (rect.width && rect.height) {
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${rect.height}px`;
      } else {
        canvas.style.maxWidth = '100%';
      }
      img.setAttribute('data-acc-gif-frozen', 'true');
      img.insertAdjacentElement('afterend', canvas);
      this.frozenGifs.push({ img, canvas, inlineDisplay: img.style.display });
      img.style.display = 'none';
    } catch {
      // Leave the GIF animated rather than risk breaking the image.
    }
  },

  unfreezeGifImages() {
    this.pendingGifs.forEach(finish => finish());
    (this.frozenGifs || []).forEach(({ img, canvas, inlineDisplay }) => {
      if (canvas) canvas.remove();
      if (img) {
        img.style.display = inlineDisplay || '';
        img.removeAttribute('data-acc-gif-frozen');
      }
    });
    this.frozenGifs = [];
  },

  /**
   * Pauses the videos, animated GIFs and SVG SMIL animations in a subtree.
   * @param {Document | Element} root
   * @returns {void}
   */
  applyMotionPauseToMedia(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    if (root instanceof Element) {
      if (root.matches?.('video')) this.pauseVideoElement(root);
      if (root.matches?.('img')) this.freezeGifImage(root);
      if (root.matches(SMIL_ANIMATIONS)) this.pauseSvgAnimations(root.ownerSVGElement);
    }
    root.querySelectorAll('video').forEach((video) => this.pauseVideoElement(video));
    root.querySelectorAll('img').forEach((img) => this.freezeGifImage(img));
    // Start at the animation, so static icons are skipped and adding an
    // animation inside an existing SVG also pauses its timeline.
    root.querySelectorAll(SMIL_ANIMATIONS).forEach((node) => this.pauseSvgAnimations(node.ownerSVGElement));
  },

  /**
   * Pauses the SMIL animations (<animate> etc.) of one <svg>, unless the
   * page paused them itself, and remembers it so they can be resumed.
   * @param {Element} svg
   * @returns {void}
   */
  pauseSvgAnimations(svg) {
    if (typeof svg?.pauseAnimations !== 'function') return;
    if (!svg.isConnected || svg.closest('.acc-container')) return;
    try {
      if (svg.animationsPaused()) return;
      svg.pauseAnimations();
      this.pausedSvgRoots = this.pausedSvgRoots || [];
      this.pausedSvgRoots.push(svg);
    } catch {
      // Leave the SVG animating rather than break it.
    }
  },

  // Several mutation callbacks and feature updates can share one frame.
  // Only request a frame when something has changed.
  scheduleAnimationSweep() {
    if (this.motionSweepFrame != null || typeof document.getAnimations !== 'function') return;
    this.motionSweepFrame = requestAnimationFrame(() => {
      this.motionSweepFrame = null;
      this.pauseWebAnimations();
    });
  },

  /**
   * Stops the running animations that scripts started with
   * element.animate() and the like, as the stylesheet does with CSS ones:
   * one with an end jumps to it, so `finished` and `onfinish` still come
   * for page code waiting on them; an endless one is paused, since it
   * cannot finish. CSS animations and transitions are left to the
   * stylesheet, and the widget's own UI is left alone.
   * @returns {void}
   */
  pauseWebAnimations() {
    if (typeof document === 'undefined' || typeof document.getAnimations !== 'function') return;
    const isCss = (animation) =>
      (typeof CSSAnimation === 'function' && animation instanceof CSSAnimation) ||
      (typeof CSSTransition === 'function' && animation instanceof CSSTransition);
    this.pausedWebAnimations = this.pausedWebAnimations || [];
    document.getAnimations().forEach((animation) => {
      if (isCss(animation) || animation.playState !== 'running') return;
      const target = animation.effect?.target;
      if (target?.closest?.('.acc-container, .acc-rg-container, #acc-widget-host')) return;
      if (target?.getRootNode?.()?.host?.id === 'acc-widget-host') return;
      const endTime = animation.effect?.getComputedTiming?.().endTime;
      try {
        if (Number.isFinite(endTime)) {
          animation.finish();
        } else {
          animation.pause();
          this.pausedWebAnimations.push(animation);
        }
      } catch {
        // An animation that cannot finish or pause keeps running.
      }
    });
  },

  /**
   * Resumes exactly the Web Animations and SVG roots Stop Animations
   * paused; anything the page paused, cancelled or finished meanwhile
   * stays as it is.
   * @returns {void}
   */
  resumeScriptedAnimations() {
    (this.pausedWebAnimations || []).forEach((animation) => {
      if (animation.playState !== 'paused') return;
      try {
        animation.play();
      } catch {
        // Ignore animations that can no longer play.
      }
    });
    this.pausedWebAnimations = [];
    (this.pausedSvgRoots || []).forEach((svg) => {
      try {
        svg.unpauseAnimations();
      } catch {
        // Ignore SVGs that were removed or replaced.
      }
    });
    this.pausedSvgRoots = [];
  },

  /**
   * Turns the DOM side of Stop Animations on or off: videos, GIFs, Web
   * Animations and SVG SMIL, now and in content added later.
   * @param {boolean} enable
   * @returns {void}
   */
  setMediaMotionPaused(enable) {
    if (typeof document === 'undefined') return;
    if (enable) {
      this.applyMotionPauseToMedia(document);
      this.scheduleAnimationSweep();
      if (!this.motionPauseObserver && document.body && typeof MutationObserver === 'function') {
        this.motionPauseObserver = new MutationObserver((mutations) => {
          let added = false;
          let removed = false;
          mutations.forEach((mutation) => {
            if (mutation.removedNodes.length) removed = true;
            mutation.addedNodes.forEach((node) => {
              if (!(node instanceof Element)) return;
              added = true;
              this.applyMotionPauseToMedia(node);
            });
          });
          if (added) this.scheduleAnimationSweep();
          if (removed && this.pausedSvgRoots?.length) {
            this.pausedSvgRoots = this.pausedSvgRoots.filter((svg) => {
              if (svg.isConnected && svg.querySelector(SMIL_ANIMATIONS)) return true;
              svg.unpauseAnimations();
              return false;
            });
          }
        });
        this.motionPauseObserver.observe(document.body, { childList: true, subtree: true });
      }
    } else {
      if (this.motionSweepFrame != null) {
        cancelAnimationFrame(this.motionSweepFrame);
        this.motionSweepFrame = null;
      }
      if (this.motionPauseObserver) {
        this.motionPauseObserver.disconnect();
        this.motionPauseObserver = null;
      }
      document.querySelectorAll('video[data-acc-motion-paused]').forEach((video) => {
        video.removeAttribute('data-acc-motion-paused');
        // Only autoplay media restarts on its own; anything the visitor
        // started stays paused so audio doesn't blast back unexpectedly.
        if (video.hasAttribute('autoplay')) {
          try {
            const playResult = video.play();
            playResult?.catch?.(() => {});
          } catch {
            // Ignore autoplay rejections.
          }
        }
      });
      this.unfreezeGifImages();
      this.resumeScriptedAnimations();
    }
  },

  enableHighContrastMode(enable = false) {
    const X = ':not(.acc-container):not(.acc-container *):not(.acc-rg-container):not(.acc-rg-container *)';
    const config = {
      id: 'high-contrast-mode',
      css: `
        /* ── Base: force black on white ── */
        body.acc-high-contrast-mode *${X} {
          color: #000 !important;
          background-color: #fff !important;
          background-image: none !important;
          text-shadow: none !important;
          box-shadow: none !important;
        }

        body.acc-high-contrast-mode {
          background: #fff !important;
        }

        /* ── Text laid over a picture: fade the picture behind it rather
           than cover it (see markMediaOverlays) ── */
        body.acc-high-contrast-mode [data-acc-over-media]${X} {
          background-color: rgba(255, 255, 255, 0.85) !important;
        }

        body.acc-high-contrast-mode [data-acc-over-media] *${X} {
          background-color: transparent !important;
        }

        /* ── Borders: solid and visible ── */
        body.acc-high-contrast-mode *${X} {
          border-color: #000 !important;
        }

        /* ── Links: underlined, distinct color ── */
        body.acc-high-contrast-mode a${X} {
          color: #00e !important;
          text-decoration: underline !important;
        }

        body.acc-high-contrast-mode a:visited${X} {
          color: #551a8b !important;
        }

        /* ── Headings: bold black ── */
        body.acc-high-contrast-mode :where(h1,h2,h3,h4,h5,h6)${X} {
          color: #000 !important;
          font-weight: 700 !important;
        }

        /* ── Images: keep visible, add border ── */
        body.acc-high-contrast-mode img${X} {
          border: 1px solid #000 !important;
        }

        /* ── Inputs & buttons: high-contrast borders ── */
        body.acc-high-contrast-mode :where(input, textarea, select, button)${X} {
          border: 2px solid #000 !important;
          background: #fff !important;
          color: #000 !important;
        }

        /* ── Focus rings: thick, high-visibility ── */
        body.acc-high-contrast-mode :focus-visible${X} {
          outline: 3px solid #000 !important;
          outline-offset: 2px !important;
        }

        /* ── Tables: visible cell borders ── */
        body.acc-high-contrast-mode :where(table, th, td)${X} {
          border: 1px solid #000 !important;
        }
      `
    };
    this.applyToolStyle({ ...config, enable });
    document.body?.classList.toggle('acc-high-contrast-mode', !!enable);
  },

  enableReadingAid(enable = false) {
    try {
      let container = this.findElement('.acc-rg-container');
      const guideHeight = 120; // Height of the clear reading window

      // Always clean up existing listeners first to prevent duplicates
      this.detachReadingGuideListeners();

      if (enable) {
        if (!container) {
          container = document.createElement('div');
          container.setAttribute('class', 'acc-rg-container');
          container.setAttribute('aria-hidden', 'true');
          container.innerHTML = this.readingAidTemplate;
          document.body.prepend(container);
        }

        const rgTop = container.querySelector('.acc-rg-top');
        const rgBottom = container.querySelector('.acc-rg-bottom');

        const placeGuide = (clientY) => {
          // Clamped: a remembered position can fall outside a viewport
          // that shrank since (rotating a phone).
          const y = Math.min(Math.max(0, clientY), window.innerHeight);
          rgTop.style.height = `${Math.max(0, y - guideHeight / 2)}px`;
          // The bottom shade runs from the window's lower edge to the
          // viewport bottom, so it stays correct when mobile toolbars
          // resize the viewport.
          rgBottom.style.top = `${y + guideHeight / 2}px`;
          rgBottom.style.height = '';
          this.readingGuideY = y;
        };

        // Show the guide right away (mid-screen until the pointer moves):
        // touch screens have no hover that would ever reveal it.
        placeGuide(this.readingGuideY ?? window.innerHeight / 2);
        rgTop.style.display = 'block';
        rgBottom.style.display = 'block';
        this.readingAidVisible = true;

        // Taps and moves on the widget's own UI leave the guide where the
        // visitor put it on the page. While the menu is open a clear
        // overlay covers the page; over that the pointer is still on the
        // page, so only the menu, the button and the dialogs count.
        const isWidgetEvent = (event) => {
          const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
          return path.some((node) => node instanceof Element
            && node.matches('.acc-menu, .acc-toggle-btn, .acc-report-panel, .acc-annotation-popup'));
        };
        // Mouse and pen drag the window continuously, once per frame and
        // always to the latest position, so it never stops short of the
        // pointer. A touch places it where the finger lands, then the
        // page scrolls beneath it.
        let pendingY = null;
        let frame = 0;
        const onPointerMove = (event) => {
          if (event.pointerType === 'touch' || isWidgetEvent(event)) return;
          pendingY = event.clientY;
          if (frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            if (pendingY !== null && this.readingAidVisible) placeGuide(pendingY);
          });
        };
        const onPointerDown = (event) => {
          if (isWidgetEvent(event)) return;
          pendingY = null;
          placeGuide(event.clientY);
        };
        const cancel = () => {
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
        };

        document.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('pointerdown', onPointerDown, { passive: true });
        this.readingGuideListeners = { onPointerMove, onPointerDown, cancel };
      } else {
        this.readingAidVisible = false;
        if (container) {
          container.remove();
        }
      }
    } catch (e) {
      console.warn('Error with reading aid:', e);
    }
  },

  detachReadingGuideListeners() {
    const listeners = this.readingGuideListeners;
    if (!listeners) return;
    document.removeEventListener('pointermove', listeners.onPointerMove);
    document.removeEventListener('pointerdown', listeners.onPointerDown);
    if (typeof listeners.cancel === 'function') listeners.cancel();
    this.readingGuideListeners = null;
  },

  ensureMediaQuery(query) {
    if (!query || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return null;
    }
    if (!this.systemPreferenceMediaQueries) {
      this.systemPreferenceMediaQueries = {};
    }
    if (!this.systemPreferenceMediaQueries[query]) {
      this.systemPreferenceMediaQueries[query] = window.matchMedia(query);
    }
    return this.systemPreferenceMediaQueries[query];
  },

  // Apply a system-derived default for a feature. An explicit user choice
  // always wins; returns true when the stored state actually changed.
  applySystemTogglePreference(key, shouldEnable) {
    this.loadConfig();
    if (this.hasExplicitStatePreference(key)) {
      return false;
    }

    const currentValue = !!this.retrieveState(key);
    if (currentValue === shouldEnable && this.isSystemControlledPreference(key)) {
      return false;
    }

    this.updateState({ [key]: shouldEnable }, { source: 'system' });
    return true;
  },

  applySystemMotionPreference(shouldEnable) {
    return this.applySystemTogglePreference('pause-motion', shouldEnable);
  },

  applySystemContrastPreference(shouldEnable) {
    return this.applySystemTogglePreference('high-contrast-mode', shouldEnable);
  },

  detectSystemPreferences() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const reducedMotionQuery = this.ensureMediaQuery(SYSTEM_PREFERS_REDUCED_MOTION);
    const shouldPauseMotion = !!reducedMotionQuery?.matches;
    const motionChanged = this.applySystemMotionPreference(shouldPauseMotion);

    // prefers-contrast: more → high-contrast mode by default (user override
    // wins). prefers-color-scheme is intentionally NOT auto-applied: most
    // sites handle dark mode themselves and force-filtering them would make
    // things worse, not better.
    const contrastQuery = this.ensureMediaQuery(SYSTEM_PREFERS_CONTRAST);
    const shouldHighContrast = !!contrastQuery?.matches;
    const contrastChanged = this.applySystemContrastPreference(shouldHighContrast);

    if (motionChanged || contrastChanged) {
      this.applyEnhancements();
    }
  },

  clearSystemPreferenceListeners() {
    const listeners = Array.isArray(this.systemPreferenceListeners) ? this.systemPreferenceListeners : [];
    listeners.forEach((remove) => {
      if (typeof remove === 'function') {
        remove();
      }
    });
    this.systemPreferenceListeners = [];
  },

  setupMediaQueryListeners() {
    this.clearSystemPreferenceListeners();
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const reducedMotionQuery = this.ensureMediaQuery(SYSTEM_PREFERS_REDUCED_MOTION);
    const contrastQuery = this.ensureMediaQuery(SYSTEM_PREFERS_CONTRAST);

    const listen = (mediaQuery, handler) => {
      if (!mediaQuery || typeof handler !== 'function') return;
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handler);
        this.systemPreferenceListeners.push(() => mediaQuery.removeEventListener('change', handler));
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handler);
        this.systemPreferenceListeners.push(() => mediaQuery.removeListener(handler));
      }
    };

    const onReducedMotionChange = (event) => {
      const changed = this.applySystemMotionPreference(!!event.matches);
      if (changed) {
        this.applyEnhancements();
        this.syncMenuUI();
      }
    };

    const onContrastChange = (event) => {
      const changed = this.applySystemContrastPreference(!!event.matches);
      if (changed) {
        this.applyEnhancements();
        this.syncMenuUI();
      }
    };

    listen(reducedMotionQuery, onReducedMotionChange);
    listen(contrastQuery, onContrastChange);
  },

  // Hide Images keeps each picture's space, so the page does not jump, and
  // leaves alone the icons that controls are made of: an icon-only button
  // or link would otherwise turn into a blank, unlabeled-looking box.
  // Embedded frames stay too; one can be a payment form or a map.
  concealImages(enable = false) {
    const styleId = `acc-hide-images`;
    this.removeStyle(styleId);
    document.documentElement.classList.toggle(styleId, enable);
    if (enable) {
      const S = 'body > *:not(.acc-container)';
      const inButton = ':is(button, [role="button"], summary)';
      const inControl = ':is(a, button, label, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"])';
      const css = `
        ${S} img:not(${inButton} img),
        ${S} picture:not(${inButton} picture),
        ${S} svg:not(.acc-container svg):not(${inControl} svg),
        ${S} video,
        ${S} canvas,
        ${S} .video,
        ${S} .image {
          visibility: hidden !important;
        }
      `;
      this.injectStyle(styleId, css);
    }
  },

  clearSimpleLayoutDomMutations() {
    if (this.simpleLayoutRoot) {
      this.simpleLayoutRoot.classList.remove('acc-simple-layout-root');
      this.simpleLayoutRoot = null;
    }

    if (Array.isArray(this.simpleLayoutHiddenElements)) {
      this.simpleLayoutHiddenElements.forEach((element) => {
        if (element && element.classList) {
          element.classList.remove('acc-simple-layout-hidden');
        }
      });
    }
    this.simpleLayoutHiddenElements = [];
  },

  applySimpleLayoutDomMutations() {
    const root = this.getPrimaryContentRoot();
    if (!root || !document.body) return;

    this.simpleLayoutRoot = root;
    root.classList.add('acc-simple-layout-root');

    const hiddenElements = [];
    Array.from(document.body.children).forEach((child) => {
      if (!(child instanceof Element)) return;
      if (child.classList.contains('acc-container')) return;
      if (child.classList.contains('acc-rg-container')) return;
      if (child === root || child.contains(root)) return;
      child.classList.add('acc-simple-layout-hidden');
      hiddenElements.push(child);
    });

    const clutterSelectors = [
      'aside',
      'nav',
      'form',
      'footer',
      '[role="complementary"]',
      '[role="search"]',
      '[role="contentinfo"]',
      '[aria-hidden="true"]',
      '[class*="cookie"]',
      '[id*="cookie"]',
      '[class*="banner"]',
      '[id*="banner"]',
      '[class*="popup"]',
      '[id*="popup"]',
      '[class*="modal"]',
      '[id*="modal"]',
      '[class*="advert"]',
      '[id*="advert"]',
      '[class*="ads"]',
      '[id*="ads"]',
      '[class*="sidebar"]',
      '[id*="sidebar"]',
      '[class*="social"]',
      '[id*="social"]',
      '[class*="share"]',
      '[id*="share"]',
      '[class*="newsletter"]',
      '[id*="newsletter"]',
      '[class*="related"]',
      '[id*="related"]',
      '[class*="comment"]',
      '[id*="comment"]',
      '[class*="footer"]',
      '[id*="footer"]',
      '[class*="promo"]',
      '[id*="promo"]'
    ].join(',');

    root.querySelectorAll(clutterSelectors).forEach((element) => {
      if (!(element instanceof Element)) return;
      if (element.closest('.acc-container')) return;
      if (element === root) return;
      element.classList.add('acc-simple-layout-hidden');
      hiddenElements.push(element);
    });

    this.simpleLayoutHiddenElements = hiddenElements;
  },

  enableSimpleLayout(enable = false) {
    const S = 'body.acc-simple-layout-enabled';
    const R = `${S} .acc-simple-layout-root`;
    const X = ':not(.acc-container):not(.acc-container *)';
    const config = {
      id: 'simple-layout',
      css: `
        /* ── Body & root container ── */
        ${S} {
          background: #fff !important;
        }

        ${S} .acc-simple-layout-hidden {
          display: none !important;
        }

        ${R} {
          max-width: 72ch !important;
          margin: 0 auto !important;
          padding: clamp(20px, 4vw, 40px) 20px !important;
          position: relative !important;
          border-radius: 0 !important;
          box-shadow: none !important;
        }

        /* ── Universal decoration strip ── */
        ${R} :where(*)${X} {
          background-color: transparent !important;
          background-image: none !important;
          box-shadow: none !important;
          text-shadow: none !important;
          border-color: transparent !important;
        }

        /* ── Layout linearization ── */
        ${R} :where(div, section, article, header, main, footer, figure, figcaption, details, summary, hgroup, search)${X} {
          display: block !important;
          position: static !important;
          float: none !important;
          transform: none !important;
          columns: auto !important;
          column-count: auto !important;
          width: auto !important;
          min-width: 0 !important;
          max-width: 100% !important;
          margin-left: 0 !important;
          margin-right: 0 !important;
          padding-left: 0 !important;
          padding-right: 0 !important;
        }

        /* ── Color reset ── */
        ${R} :where(h1, h2, h3, h4, h5, h6)${X} {
          color: #111 !important;
        }

        ${R} :where(p, li, dt, dd, td, th, span, blockquote, figcaption, label, summary, details)${X} {
          color: #222 !important;
        }

        ${R} :where(a)${X} {
          color: #1a0dab !important;
        }

        ${R} :where(a:visited)${X} {
          color: #681da8 !important;
        }

        /* ── Typography ── */
        ${R} :where(*)${X} {
          font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
        }

        ${R} :where(p, li, dt, dd, blockquote, figcaption, td, th, label, summary)${X} {
          font-size: clamp(1rem, 0.95rem + 0.25vw, 1.125rem) !important;
          line-height: 1.8 !important;
          letter-spacing: 0.01em !important;
          max-width: 70ch !important;
        }

        ${R} :where(h1)${X} {
          font-size: 2em !important;
          line-height: 1.2 !important;
          margin: 0.67em 0 !important;
          font-weight: 700 !important;
        }

        ${R} :where(h2)${X} {
          font-size: 1.5em !important;
          line-height: 1.25 !important;
          margin: 0.83em 0 !important;
          font-weight: 700 !important;
        }

        ${R} :where(h3)${X} {
          font-size: 1.25em !important;
          line-height: 1.3 !important;
          margin: 1em 0 !important;
          font-weight: 600 !important;
        }

        ${R} :where(h4, h5, h6)${X} {
          font-size: 1.1em !important;
          line-height: 1.35 !important;
          margin: 1em 0 !important;
          font-weight: 600 !important;
        }

        /* ── Decorative images hidden ── */
        ${R} :where(img[role="presentation"], img[alt=""], img:not([alt]), svg[aria-hidden="true"])${X} {
          display: none !important;
        }

        /* ── Meaningful borders restored ── */
        ${R} :where(hr)${X} {
          border: none !important;
          border-top: 1px solid #d1d5db !important;
          margin: 1.5em 0 !important;
        }

        ${R} :where(blockquote)${X} {
          border-left: 4px solid #d1d5db !important;
          padding-left: 1em !important;
          margin-left: 0 !important;
          font-style: italic !important;
        }

        ${R} :where(table)${X} {
          border-collapse: collapse !important;
          max-width: 100% !important;
          overflow-x: auto !important;
          display: table !important;
        }

        ${R} :where(th, td)${X} {
          border: 1px solid #d1d5db !important;
          padding: 8px 12px !important;
          text-align: left !important;
        }

        ${R} :where(th)${X} {
          font-weight: 600 !important;
          background: #f8f9fa !important;
        }

        /* ── Lists ── */
        ${R} :where(ul, ol)${X} {
          padding-left: 1.5em !important;
          margin: 0.75em 0 !important;
        }

        ${R} :where(li)${X} {
          display: list-item !important;
          margin: 0.25em 0 !important;
        }

        /* ── Code blocks ── */
        ${R} :where(pre)${X} {
          background: #f6f8fa !important;
          border-radius: 6px !important;
          padding: 1em !important;
          overflow-x: auto !important;
          max-width: 100% !important;
        }

        ${R} :where(code, kbd, samp)${X} {
          font-family: ui-monospace, "SFMono-Regular", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace !important;
          font-size: 0.9em !important;
        }

        ${R} :where(code):not(pre code)${X} {
          background: #f0f2f5 !important;
          padding: 0.15em 0.4em !important;
          border-radius: 3px !important;
        }

        /* ── Empty wrapper collapse ── */
        ${R} :where(div:empty)${X} {
          display: none !important;
        }

        /* ── Media ── */
        ${R} :where(img, video, iframe)${X} {
          max-width: 100% !important;
          height: auto !important;
          border-radius: 4px !important;
        }
      `
    };

    this.applyToolStyle({ ...config, enable });
    document.body?.classList.toggle('acc-simple-layout-enabled', !!enable);

    this.clearSimpleLayoutDomMutations();
    if (enable) {
      this.applySimpleLayoutDomMutations();
    }
  },

  applyEnhancements() {
      const { states } = this.loadConfig();
      this.concealImages(states && states['hide-images']);
      this.highlightLinks(states && states['highlight-links']);
      this.adjustLetterSpacing(states && states['letter-spacing']);
      this.adjustLineSpacing(states && states['line-spacing']);
      this.enableBoldText(states && states['bold-text']);
      this.enableReadableText(states && states['readable-text']);
      this.enableReadingAid(states && states['reading-aid']);
      this.pauseMotion(states && states['pause-motion']);
      this.enableLargePointer(states && states['large-pointer']);
      this.enableAnnotations(states && states['annotations']);
      this.enableTextToSpeech(states && states['text-to-speech']);
      this.enableSimpleLayout(states && states['simple-layout']);
      // After Simplify Layout, which changes the sizes Font Size starts from.
      this.scaleText(this.resolveTextScale(states && states['text-scale']));
      this.enableMuteSounds(states && states['mute-sounds']);
      this.enableTextMagnifier(states && states['text-magnifier']);
      this.enableTooltips(states && states['tooltips']);
      // Last, so Smart Contrast reads the colors the options above left.
      this.applyContrastMode(states);
    },

  resetEnhancements() {
      this.saveConfig({ states: {}, systemDefaults: {}, profileSnapshots: {} });
      Object.keys(this.multiLevelFeatures).forEach(key => {
        this.multiLevelFeatures[key].currentIndex = -1;
      });
      const selected = this.queryWidgetAll('.acc-selected');
      selected.forEach(el => {
        el.classList.remove("acc-selected");
        el.setAttribute('aria-pressed', 'false');
      });
      const indicators = this.queryWidgetAll('.acc-progress-indicator');
      indicators.forEach(indicator => {
        const dots = indicator.querySelectorAll('.acc-progress-dot');
        dots.forEach(dot => dot.classList.remove('active'));
      });
      const menu = this.queryWidget('.acc-menu');
      
      // Remove focus from active element to fix the persistent focus ring bug
      const focused = this.getActiveElement();
      if (focused && typeof focused.blur === 'function') {
        focused.blur();
      }
      this.clearPageEffects();
      this.refreshSmartContrast();
      this.clearSystemPreferenceListeners();
      this.detectSystemPreferences();
      this.setupMediaQueryListeners();
      // System defaults may have switched features back on just now.
      this.syncMenuUI(menu);
      this.updateViolationBubble(this.axeScanResults);
    },

  // Takes every option's effect off the page: styles, classes, marks,
  // inline sizes and colors, and the listeners, observers and elements the
  // options added. Saved settings are left alone, so Reset saves the empty
  // state first and destroy() keeps the visitor's choices for next time.
  clearPageEffects() {
      this.activeColorFilterKey = null;
      this.unfilteredBodyBackground = null;
      // Drops a reading font still waiting for its file.
      this.readableFontRequest = (this.readableFontRequest || 0) + 1;
      const styleIds = [
        'acc-bold-text',
        'acc-letter-spacing',
        'acc-line-spacing',
        'acc-large-pointer',
        'acc-highlight-links',
        'acc-readable-text',
        'acc-pause-motion',
        'acc-hide-images',
        'acc-filter-style',
        'acc-dark-contrast',
        'acc-high-contrast-mode',
        'acc-simple-layout'
      ];
      styleIds.forEach(id => this.removeStyle(id));
      this.clearSimpleLayoutDomMutations();
      document.documentElement.classList.remove(
        'acc-filter',
        'acc-dark-contrast',
        'acc-smart-contrast',
        'acc-saturation',
        'acc-bold-text',
        'acc-letter-spacing',
        'acc-line-spacing',
        'acc-large-pointer',
        'acc-highlight-links',
        'acc-readable-text',
        'acc-pause-motion',
        'acc-hide-images',
        'acc-high-contrast-mode',
        'acc-simple-layout'
      );
      document.body?.classList.remove('acc-simple-layout-enabled');
      document.body?.classList.remove('acc-high-contrast-mode');
      this.disconnectTextScaleObserver();
      this.currentTextScaleMultiplier = 1;
      this.textScaleLayout = null;
      this.clearTextScale();
      this.clearSmartContrast();
      this.stopSmartContrastWatch();
      this.smartContrastActive = null;
      this.clearMediaOverlays();
      this.clearMaskIcons();
      if (this.contrastLoadHandler) {
        window.removeEventListener('load', this.contrastLoadHandler);
        this.contrastLoadHandler = null;
      }
      this.enableReadingAid(false);
      this.disableAnnotations();
      this.stopSpeech();
      this.stopTtsClickMode();
      this.setMediaMotionPaused(false);
      this.enableMuteSounds(false);
      this.enableTextMagnifier(false);
      this.enableTooltips(false);
    },

};
