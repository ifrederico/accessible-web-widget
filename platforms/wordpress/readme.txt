=== Handrail Accessibility Widget ===
Contributors: ifrederico
Tags: accessibility, a11y, widget, contrast, text-to-speech
Requires at least: 5.0
Tested up to: 7.1
Requires PHP: 7.2
Stable tag: 1.9.0
License: MIT
License URI: https://opensource.org/licenses/MIT

Adds the Handrail accessibility widget to your site: font sizing, contrast modes, dyslexia-friendly font, text-to-speech, and more.

== Description ==

Handrail is a small floating panel that gives your visitors accessibility controls they actually want — font sizing, contrast modes, a dyslexia-friendly font, animation pausing, text-to-speech, and more. Like a real handrail: quiet support that helps without claiming to fix the building.

Everything the widget needs is bundled with the plugin and served from your own site — the widget script, the OpenDyslexic font, and the optional audit engine. No external requests, no CDNs, no tracking, no accounts. Configure position, button size, and language from Settings > Handrail Accessibility Widget.

The widget is free and open source (MIT), with no paid tier. It stores visitor preferences in the browser. See the FAQ below for how settings are saved.

Note: this widget is a complement to — not a substitute for — real accessibility work (semantic HTML, ARIA, keyboard navigation, alt text). It does not guarantee compliance with WCAG, ADA, Section 508, or any other standard.

== Installation ==

1. Upload the `handrail-widget` folder to `/wp-content/plugins/`, or install via the Plugins screen.
2. Activate the plugin through the Plugins screen in WordPress.
3. Go to Settings > Handrail Accessibility Widget to configure position, size, and language.

== Frequently Asked Questions ==

= Does this make my site WCAG/ADA compliant? =

No. No overlay does. Use it as a convenience layer on top of a properly built, accessible site.

= Where does the script load from? =

From your own site. The widget script, the OpenDyslexic font, and the audit engine (axe-core, used only in developer mode) are all bundled inside the plugin — no external requests are made.

= Does the plugin collect any data? =

The plugin has no tracking or analytics. It saves preferences such as font size, contrast and selected profiles in the visitor's browser using localStorage. If the browser blocks writes or storage is full, the widget falls back to an accweb cookie. The browser sends that cookie to your site with requests.

== Source Code ==

The bundled JavaScript is built from public, human-readable source code:

* `js/accessible-web-widget.wp.min.js` — the widget itself. Source repository: https://github.com/ifrederico/accessible-web-widget (MIT). Build with `npm install && npm run build` (Rollup); this file is the `dist/accessible-web-widget.wp.min.js` output, a WordPress-specific build with no remote fallback URLs.
* `js/axe.min.js` — axe-core 4.11.1 by Deque Systems, unmodified. Source repository: https://github.com/dequelabs/axe-core (MPL-2.0). Loaded only in developer mode, which is available to logged-in administrators who add `?acc-dev` to the page address.
* `fonts/OpenDyslexic3-Regular.*` — OpenDyslexic by Abbie Gonzalez, https://opendyslexic.org/ (SIL OFL 1.1; see `fonts/LICENSE.txt`).
* `fonts/inter-*.woff2` — Inter by The Inter Project Authors, https://github.com/rsms/inter (SIL OFL 1.1; see `fonts/LICENSE.txt`). The menu's own font, split by script.
* The icons inside the widget script are Heroicons by Tailwind Labs, https://github.com/tailwindlabs/heroicons (MIT), in the panel, and Material Symbols by Google, https://github.com/google/material-design-icons (Apache 2.0), on the floating button.

== Screenshots ==

1. The Handrail panel open on a page — accessibility profiles, text-to-speech, and text controls.

== Changelog ==

= 1.9.0 =
* Saved preferences now survive a page reload when browser storage is full. Developers can use cookieFallback to disable the settings cookie and saveAfterChoice to wait for a visitor's first choice before saving.
* Stop Animations now covers more spinners, script animations and inline SVG animations. It also turns off CSS smooth scrolling on the document root. Scripts can still request smooth scrolling explicitly.
* Selected controls can use a separate activeColor. Secondary text and control borders adapt to the theme in browsers that support color mixing. The language list keeps its fallback colors in older browsers.
* Developers can use fontFamily to set the typeface for the panel and report.
* Single-page apps can call AccessibleWebWidget.instance.destroy() to remove the widget and its page effects while keeping saved preferences for the next visit.
* Thanks to @schlch for these contributions.

= 1.8.2 =
* Fixed the widget not loading at all (no button and no menu) in Safari older than 16.4, and on iPhones and iPads with iOS older than 16.4. Thanks to @schlch for the fix.
* Text styles a theme sets on the whole page, such as all capitals or italics, no longer change the look of the accessibility menu or its button. Thanks to @schlch for the fix.

= 1.8.1 =
* Fixed the accessibility menu closing immediately when opened from the keyboard skip link or a page button that calls AccessibleWebWidget.instance.open(). Clicking outside the open menu still closes it. Thanks to @schlch for the fix.

= 1.8.0 =
* A new look for the panel. The options are one grid of tiles, three per row (two on phones), with no "On" and "Off" words: a tile that is on turns blue and gets a check mark. Language and Profiles are two rows at the top that open in place, and one Reset button shows how many options are on.
* The panel's text is set in the Inter font. It is bundled with the plugin and served from your own site, and is fetched only when a visitor opens the panel.
* Contrast is one tile with three choices: Smart Contrast, which recolors only the text that is hard to read, Dark Contrast and Light Contrast. Light Contrast replaces the separate High Contrast tile.
* Font Size is a tile with three steps (110%, 125%, 150%) instead of a slider; a size saved by the slider moves to the nearest step. Line Height and Letter Spacing have three steps each, and Line Height starts gentler than before. Text to Speech is the first tile, and tapping it again changes the reading speed.
* New: Tooltips shows the hidden name of an icon button, or the description of a picture, in a large bubble on hover and on keyboard focus. Dyslexia Font has a tile of its own.
* Visitors can move the floating button to the other side of the screen, or hide it for this visit, a day, a week or always, from the new "more" button (three dots) in the panel's header.
* Options work better together: Dark Contrast with Simplify Layout, Font Size, Line Height and Letter Spacing under Simplify Layout, Smart Contrast with Invert Colors and Saturation, and profiles that share an option.
* Hide Images keeps each picture's space, so the page does not jump, and leaves embedded frames such as maps and payment forms alone. Dark and Light Contrast keep text over a banner picture readable without covering the picture.
* Page Structure names landmarks in plain words ("Navigation", "Main content", "Footer") and opens over the panel. The Accessibility Report, for administrators in developer mode, has a new layout with one card per result and a button to copy the element's code.
* The panel and the floating button are now visible in Windows high-contrast themes.
* Removed the Highlight Title tile. Highlight Links stays.
* "Text to Speech" and "Simplify Layout" are now translated in Italian, French, German, Russian, Polish, Romanian, Dutch and Ukrainian; they were shown in English.
* New menu texts in this version were translated by machine. Corrections from native speakers are welcome.

= 1.7.0 =
* Developer mode (the Annotations and Accessibility Report tools) is now available only to logged-in administrators. Before, any visitor could turn it on by adding `?acc-dev=true` to a page address, which also loaded the audit engine. Administrators turn it on as before, by adding `?acc-dev` or `?acc-dev=true` to the page address.

= 1.6.3 =
* Saturation has a third level, Monochrome, which shows the page in grayscale. Tap the Saturation tile to cycle Low, High, Monochrome, off. It is remembered between visits and cleared by Reset like the other levels. Thanks to @eliran-positive for the contribution.

= 1.6.2 =
* Works much better on phones. The menu keeps compact two-column rows instead of switching to tall tiles, so it needs about half the scrolling; scrolling inside it no longer moves the page behind it; and on phones held sideways the header and footer take less room.
* Reading Guide now appears as soon as it is turned on, and a tap moves it. Text Magnifier opens with a tap and stays a readable size on small screens. Big Cursor is hidden on touch-only devices, where there is no cursor to enlarge.
* Focus rings now appear only for keyboard users and no longer stay stuck after a click or tap; the Font Size slider shows one too. Hover effects no longer stick on touch screens, and Escape closes the language list before the menu.
* Screen readers now hear "Contrast: Light", "Saturation: Low", or "Readable Font: Lexend" instead of only the level name.
* Fixed text added to the page after the text size was changed (for example, content loaded later inside a link) being enlarged twice.

= 1.6.1 =
* Fixed text sizing on nested elements, such as a link with a span inside it. The inner element was scaled twice, so it came out larger than the text around it. Thanks to @AdamMagued for the fix.

= 1.6.0 =
* Removed the text alignment control introduced in 1.5.4. Overriding the alignment of every heading, paragraph, and list item fought with the way most sites are designed, and the result didn't read well in practice. Pages now keep their authored alignment.
* Fixed the Reading Guide disappearing whenever Simplify Layout was switched on. The two can now be used together. Thanks to @njf0x for the fix.

= 1.5.4 =
* Adds a logical text alignment control that cycles through Start, Center, End, and the page's original alignment. Start and End follow the text direction for left-to-right and right-to-left content, and the preference persists until reset.
* Completes the Spanish translations for annotations, text-to-speech, speech playback, Simplify Layout, reading status, and the new text alignment control.

= 1.5.3 =
* 34 new interface languages, for 54 total — including Chinese (Simplified and Traditional), Japanese, Korean, Hindi, Bengali, Arabic-script Persian and Urdu, and many more. Every UI label is translated.

= 1.5.2 =
* Site language: the widget now follows the site's declared language (`<html lang>`) instead of defaulting to the visitor's browser language. A language the visitor picks in the widget menu still wins.
* Stop Animations — and the Seizure Safe profile — now also pauses videos and freezes animated GIFs.
* The Dyslexia Font toggle is now a Readable Font control with three choices: OpenDyslexic, Atkinson Hyperlegible, and Lexend. All three fonts are bundled with the plugin and served from your own site.
* Seven new languages: Swedish, Danish, Catalan, Slovenian, Latvian, Greek, and Georgian (20 total).
* Profiles display two per row, halving the menu's height.
* The widget works on sites with a strict Content Security Policy.

= 1.3.5 =
* Renamed to Handrail Accessibility Widget.
* Removed the credit link from the widget panel.
* The bundled widget script is now a WordPress-specific build that contains no remote fallback URLs, and the readme documents where all bundled source code lives.

= 1.3.4 =
* All assets are now bundled with the plugin and served from your own site: the widget script (previously loaded from the jsDelivr CDN), the OpenDyslexic font, and the axe-core audit engine used in developer mode. The plugin no longer makes any external requests.

= 1.3.3 =
* Completes the developer-mode gating from 1.3.2: a previously saved Annotations preference no longer downloads or runs the audit engine (axe-core) on normal visits. The audit engine now loads only with ?acc-dev=true, without exceptions.

= 1.3.2 =
* The background accessibility scan (axe-core) and the violation-count bubble now run only in developer mode (?acc-dev=true). Regular visitors no longer download or execute the audit engine, making the widget lighter on every page view.
* Security maintenance for development dependencies (build and test tooling only; the shipped widget has no runtime dependencies).

= 1.3.1 =
* Fixes the menu opening on the right side when the widget button is positioned bottom-left or top-left; the panel now docks to the button's edge.
* Adds an optional menuPosition ('left' or 'right') setting to override the docking side independently of the button position.

= 1.3.0 =
* Bundles widget version 1.3.0: the menu now opens as a full-height side panel with an "Accessibility Options" header, the language picker beside the close button, one-tap profiles as toggle switches, and a roughly 20% wider layout.
* Improved keyboard and screen-reader behavior: opening the menu focuses the dialog itself and the focus trap handles Shift+Tab from the dialog.

= 1.2.0 =
* Bundles widget version 1.2.0: accessibility profiles, page structure navigator, text magnifier, mute sounds, Shadow DOM UI, RTL layout with Arabic and Hebrew, and pt-BR translations.
* Regional language codes such as "pt-BR" now resolve to the matching dictionary instead of falling back to English.

= 1.1.4 =
* Initial plugin release, bundling widget version 1.1.4.
