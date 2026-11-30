# Robustness

## Purpose

The site keeps working for a visitor whose phone or browser lacks or refuses something it uses, or departs from the specs. Visitors use it untrained, on whatever phone and browser they carry, outdoors, for a few hours (docs/backlog.md, Purpose), and a failure there is reported to nobody.

## Situation

- Visitors arrive from a sign's QR code: through the phone's camera app, Google Lens, or a messenger. Some of these open the site in their own in-app browser (a webview), which may refuse location or the compass without asking, keep no storage between visits, and stop audio when the screen locks.
- Switzerland has switched 3G off, which in the maintainer's assessment retires phones from 2017 and earlier among the visitors here. Devices that can't run the map are rare enough that saying so is sufficient for now (a static map: docs/backlog.md, Later).
- There is no telemetry and no device lab: a Samsung phone (Samsung Internet, Chrome), desktop browsers, and headless Chromium/Edge for scripted checks. iOS is known from documentation and model knowledge; iPhones are within reach only indirectly, through people who have one.
- Known departures from the specs, and where the site meets them:
  - Samsung Internet lays a fixed page out under its bottom toolbar; the surface takes the height of the window the visitor sees (src/app/main.ts).
  - Browsers can darken pages by their own rules. Chrome's auto dark leaves a page alone once its declared scheme is dark. Samsung Internet names three signals: the `color-scheme` meta tag, the CSS property, and dark styles under `@media (prefers-color-scheme: dark)`; the site gives all three in the built page and has a dark of its own (docs/design/dark.md). Samsung Internet's dark mode shows it only when the visitor turns on Labs, "Use website dark theme" (so on the test phone); otherwise it repaints the light page all the same, as developer reports up to version 30 (Chromium 143) say, and Samsung's staff say a page can't opt out. The repaint darkens CSS backgrounds, borders and gradients, lightens text, dims images without inverting them, and leaves canvas and video alone. Warm colours shift most, and the algorithm is undocumented and changes between versions. Through it the sheet and the controls stay legible as a darkened light page; the map and what sits on it are canvas and stay as they are (docs/design/dark.md); the footer logos keep the white ground in their files (docs/design/trail-content.md, trail.json). Headless Chromium with `--blink-settings=forceDarkModeEnabled=true` and a light preference approximates the repaint: its most noticeable effects are the test phone's.
  - iOS asks for the compass only from a tap, and gives a heading of its own (`webkitCompassHeading`); Android gives absolute orientation that the site turns into one.
  - iOS plays audio only from a tap; lock-screen controls depend on the Media Session, which some webviews lack.
  - Mobile browsers discard tabs after screen-lock; the site saves where the visitor was when the page is hidden (docs/design/surface.md, State).
  - Mobile GPUs drop the WebGL context after time in the background. MapLibre restores it itself on `webglcontextrestored`.
  - iOS 15 has no Permissions API, so there location comes back only on a tap, not by itself after a reload.
  - WebKit on iOS scrolls a scroll container by touch only if the container itself takes pointer events (no `pointer-events: none`, `visibility: hidden` or inertness), and then across its whole box, whatever lies under the finger: otherwise the container's native scroll view is switched off for touches (WebCore, `RenderLayerBacking::updateAfterDescendants`, from `visibleToHitTesting`) and passed over when iOS looks for the view a touch scrolls (WebKit, `_web_findDescendantViewAtPoint` in RemoteLayerTreeViews.mm). Chromium browsers scroll the nearest scrollable ancestor of what was touched. [WebKit bug 183870](https://bugs.webkit.org/show_bug.cgi?id=183870) has reported it since 2018. The sheet takes no pointer events, so that touches above the card reach the map; on an iPhone with iOS 27 it didn't move under a finger at any height, while the map panned. A scroll container in the card that takes pointer events is found instead, and iOS hands a vertical swipe on from it to the sheet: on iOS the card's head, body and end and the scroll marker's touch target are each one, and the end reaches down to the card's bottom edge (src/app/style.css).

## How the site meets it

- The floor is iOS 15 (WebGL2, docs/backlog.md, Stack). The build lowers syntax to Safari 15, Chrome 100 and Firefox 100, the map's worker included (it is bundled, not copied); otherwise one class static block (Safari 16.4) would stop the whole script. CSS beyond the floor has a fallback before it (`vh` before `dvh`; colour mixing done in script). APIs are not polyfilled.
- What the site uses and what it does where that fails:
  - The map (no WebGL2: an old or blocked GPU, WebGL switched off; MapLibre throws): the map's place says so, and the cards work without it.
  - A map style given as a URL that fails to load: the map says it isn't loading and tries again. Tiles that fail are retried by MapLibre; dead spots are version 7's (offline).
  - Location refused, unavailable (no fix yet, the webview case too) or not on https: one line says so.
  - Audio that can't play: the player says so. Media Session actions a browser lacks are skipped.
  - Storage that is missing or throws (private windows, webviews, blocked site data): the site starts fresh each time.

## Not known

- iOS as a whole: WebGL context restore after a long background, audio with the screen locked (not tried on Android either), the compass prompt, the sheet's lowest position above the home indicator, whether the sheet scrolls from the card's scroll containers before iOS 27 and on the site itself (an iPhone with iOS 27 tried them on a test page, without the scroll marker's touch target and without the end reaching the card's bottom edge), whether double-tap zoom is back within them (a `touch-action` holds only up to the nearest scroll container, so the card's no longer reaches a touch inside them), whether the compass reports an estimate of its error in ordinary use (a negative `webkitCompassAccuracy` is none; the site then trusts the course over it while walking), and whether MapLibre or the engine calls APIs newer than iOS 15 (the build lowers syntax, not APIs).
- In-app browsers: which ones the common QR paths open in this region, and what each of them refuses.
- Browser translation (Chrome, Samsung) offered over the site's own language choice: the page's language is set to the one shown, and cards are re-rendered whole, so a translated card should survive a change of station. Untested.
