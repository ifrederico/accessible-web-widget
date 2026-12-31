# tests/

Playwright smoke coverage for critical behavior.

## Run

- `npm run test:smoke`

## Covered Scenarios

- auto-init toggle render
- global constructor availability
- menu open/close, including from the skip link and a page button calling
  `open()`, and closing on a click outside the panel
- persistence across reload; `cookieFallback: false` and `saveAfterChoice`
  (via their data attributes, including no storage write before a choice),
  and the cookie fallback without them, each where localStorage refuses
  writes and where any access to it is blocked; page markup can't override
  the two options. Saved choices survive startup and reload when
  localStorage is readable but full, including with the default options.
- dev mode report visibility, and the two keys it needs (`devTools` /
  `data-acc-dev-tools` plus `?acc-dev`)
- data-attribute position/offset/size behavior
- phone behavior under touch emulation (`mobile.spec.js`, Pixel 7): the tile
  grid across the screen, no page scroll behind the menu, touch-only options,
  tap-driven reading guide and text magnifier
- focus rings: none after mouse/touch, kept for keyboard
- panel font (`theme-font.spec.js`): no `fontFamily` keeps the panel's own
  font; a `fontFamily` the page defines with `@font-face` is used inside the
  shadow root, from `theme` or as a top-level option
- menu layout: header with only title and close, Language and Profiles rows
  expanding in place, one tile grid (three per row on desktop, two on narrow
  phones) with visually hidden group headings, on-state check badge
- on-state and muted colours (`theme-colors.spec.js`): without `activeColor`
  options that are on keep the brand colour; `activeColor` draws them; notes
  and secondary text stay readable on a dark card
- Font Size tile: 110/125/150/off, persistence, snapping a value saved by
  the old slider
- Text to Speech tile: normal/slow/fast/off, speed persistence, legacy `true`
- `ttsLocalVoicesOnly`: a voice on the device only, also over a configured
  cloud voice name, and Text to Speech turned off with a message when there
  is none; a voice name only chooses among voices of the page's language,
  regional variants and other codes for it (nb-NO for no) included; voices
  still loading are waited for, then the paragraph clicked last is read, and
  nothing is read once Text to Speech is turned off; a cloud voice still
  reads without the option
- Reset: count badge and disabled state when nothing is on
- `destroy()` (`destroy.spec.js`) removes page effects and listeners even
  when the browser ignores listener signals. Tests cover early teardown,
  pending loads, duplicate scripts, restoring page styles and restarting
  with saved settings.
- launcher theme (`theme.spec.js`): the default look unchanged, a light brand
  colour with a dark `textColorInverted` on the icon and inner ring,
  `focusRingColor` on the focus outline, and system colours winning in
  high-contrast themes
- shadow host isolation: inherited text styles on the page `body` (case,
  italics, shadow, indent, cursor) do not reach the menu or the launcher
- options used together (`combinations.spec.js`): tiles that touch the same
  text in either order and after a reload, profiles on top of tiles, and page
  options that must not change the widget's own menu and dialogs
- Stop Animations (`features.spec.js`, `unit/stop-animations.test.js`):
  `::before` spinners and animation delays, Web Animations checked at most
  once per frame, SVG SMIL added or removed later, CSS scroll behavior
  on the root, `transitionend` still firing, videos and GIFs
