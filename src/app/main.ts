// The surface (docs/design/surface.md): one map, one sheet, one selection.
//
// Selection: item 0 is the trail, 1..n the stations. Marker taps, the card's
// links, arrow keys and the address all go through select(); the map, the card
// and the address follow it.
//
// Portrait: the map fills the screen; the sheet is a scroll container over it
// whose top is a transparent spacer (touches there reach the map). Scroll
// offset 0 is the sheet at its lowest, peekAt at its peek, fullExtent() the
// card's top at the sheet's top; past that the card's content scrolls under
// its sticky head. Landscape and desktop: the same elements side by side with
// a draggable divider.

import "@fontsource-variable/public-sans";
import "./style.css";
// Every stylesheet of the engine's before the trail's theme.css, which virtual:trail brings;
// here only, as card.ts and what it imports also run in Node, for the pages' markup (vite.config.ts).
import "maplibre-gl/dist/maplibre-gl.css";
import "./content/player.css";
import "./language.css";
import "./walking.css";
import trail from "virtual:trail";
import { renderCard } from "./card.ts";
import { TrailMap, type View } from "./map.ts";
import { cardDefault, cardLimits, clampCard } from "./layout.ts";
import { Player } from "./player.ts";
import { mountPhotoView } from "./photo-view.ts";
import { mountPhotoRuns } from "./photo-run.ts";
import { Here } from "./here.ts";
import { Walking } from "./walking.ts";
import { BasemapChoice } from "./basemaps.ts";
import { EdgeMarks } from "./edge.ts";
import { EDGE_SELECTION, paintEdgeSelection } from "./on-map.ts";
import { session, store } from "./store.ts";
import { uiStrings } from "./strings.ts";
import { mountLanguage, pickLanguage, textFor } from "./language.ts";
import { mountTopBar } from "./top-bar.ts";

const lang = pickLanguage(trail);
const s = uiStrings(lang);
const last = trail.items.length - 1;

const root = document.documentElement;
const surface = document.getElementById("app")!;
// The surface is as tall as the window the visitor sees: a browser can lay a
// fixed page out under its own toolbar (Samsung Internet), and the sheet's
// bounds and the visible map are both measured from this one height (viewH).
const fitSurface = () => root.style.setProperty("--view-h", `${innerHeight}px`);
fitSurface();
addEventListener("resize", fitSurface);
/** The surface's height: the screen the sheet and the map share. */
const viewH = () => surface.clientHeight;
const sheet = document.getElementById("sheet")!;
const spacer = sheet.querySelector<HTMLElement>(".sheet-spacer")!;
const card = document.getElementById("card")!;
const divider = document.getElementById("divider")!;
const sideBySide = matchMedia("(min-aspect-ratio: 1/1)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

if (trail.theme.accent) root.style.setProperty("--accent", trail.theme.accent);
if (trail.theme.accentDark) root.style.setProperty("--accent-dark", trail.theme.accentDark);
// Fills and text derived from the accent, for light and dark paper
// (docs/design/dark.md); color-mix needs Safari 16.2, the floor is iOS 15.
type RGB = [number, number, number];
const WHITE: RGB = [255, 255, 255];
/** Any CSS colour as RGB, through a canvas, which normalises opaque colours to #rrggbb. */
function rgbOf(value: string): RGB | undefined {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !value.trim()) return undefined;
  ctx.fillStyle = value.trim();
  const m = /^#([0-9a-f]{6})$/i.exec(ctx.fillStyle);
  if (!m) return undefined;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
/** a mixed into b (share = a's part). */
function mix(a: RGB, b: RGB, share: number): RGB {
  return a.map((x, i) => Math.round(x * share + b[i] * (1 - share))) as RGB;
}
const rgbCss = ([r, g, b]: RGB) => `rgb(${r} ${g} ${b})`;
/** WCAG contrast ratio. */
function contrast(a: RGB, b: RGB): number {
  const lum = (c: RGB) => {
    const [r, g, bl] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
function deriveAccent() {
  const css = getComputedStyle(root);
  const accent = rgbOf(css.getPropertyValue("--accent"));
  if (!accent) return;
  root.style.setProperty("--accent-tint-light", rgbCss(mix(accent, WHITE, 0.28)));
  // The dark values need the dark paper, which the stylesheet gives only while dark is on.
  const paper = darkScheme.matches ? rgbOf(css.getPropertyValue("--paper")) : undefined;
  if (!paper) return;
  root.style.setProperty("--accent-tint-dark", rgbCss(mix(accent, paper, 0.3)));
  // The accent as text on dark paper: lightened toward white until it reads outdoors (6:1).
  let text = accent;
  for (let share = 0.95; contrast(text, paper) < 6 && share >= 0; share -= 0.05) text = mix(accent, WHITE, share);
  root.style.setProperty("--accent-text-dark", rgbCss(text));
}
deriveAccent();
darkScheme.addEventListener("change", deriveAccent);
sheet.setAttribute("aria-label", s.sheet);
root.lang = lang;
divider.setAttribute("aria-label", s.resize);

// The last child is the scroll marker (docs/design/surface.md, Depth). On iOS a touch scrolls the sheet only from a scroll container in the card (docs/design/robustness.md).
const moreChevron = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
card.innerHTML = `<header class="card-head"></header><div class="card-body"></div><footer class="card-end"></footer><div class="more" aria-hidden="true"><span>${s.more}${moreChevron}<span class="more-hit"></span></span></div>`;
const head = card.querySelector<HTMLElement>(".card-head")!;
const body = card.querySelector<HTMLElement>(".card-body")!;
const end = card.querySelector<HTMLElement>(".card-end")!;
const more = card.querySelector<HTMLElement>(".more")!;
const tx = textFor(trail, lang);
const player = new Player(card, tx(trail.items[0].title), s);
mountPhotoView(card, s.photoBack);
mountPhotoRuns(card);

// --- where the visitor was (survives reload and tab discard) -------------

/** What the visitor sees, in the layout they see it in (noteSeen). */
interface Seen {
  /** Sheet position as the screen y of the card's top, as a fraction of the viewport (portrait). */
  sheetTop: number;
  /** The sheet at its peek or at its lowest (sheetAt): a fraction would miss either once the window's height has changed, as it does with the browser's bars. */
  at?: "peek" | "low";
  /** Scroll offset inside the card once it is at full extent (portrait), or in the column (side by side). */
  inner: number;
  /** The middle of the map's visible part, and the zoom (TrailMap.seen); absent where the device could not show the map. */
  view?: View;
  /** "sheet" or "side". */
  layout?: string;
}
interface Saved extends Seen {
  n: number;
}
const SAVE_KEY = `${trail.id}:where`;
function readSaved(): Saved | undefined {
  try {
    const v = JSON.parse(session.get(SAVE_KEY) ?? "null");
    return v && typeof v.n === "number" ? v : undefined;
  } catch {
    return undefined;
  }
}

// --- addresses (docs/design/surface.md, State) -----------------------------
// An item's page is the site's root for the overview and <id>/ below it for a
// station (the build writes each, vite.config.ts); #<id> or #<n> on any page
// names one too, the form printed codes and older links carry. The root is
// one folder above this script, which sits in assets/ in a build and in app/
// on the dev server: it holds whichever page the visitor arrived on.
const siteRoot = new URL(/* @vite-ignore */ "../", import.meta.url).pathname;
const ids = trail.items.map((it) => it.id);
const pageOf = (n: number) => (n === 0 ? siteRoot : `${siteRoot}${ids[n]}/`);
/** An item's address for a link or the history: its page, with the address's query (a ?lang= stays). */
const href = (n: number) => pageOf(n) + location.search;

/** The item the address names: #<id> or #<n>, else the page; the overview where it names none. */
function itemFromUrl(): number {
  const ref = location.hash.slice(1);
  if (ref) {
    const byId = ids.indexOf(ref);
    if (byId > 0) return byId;
    if (/^\d+$/.test(ref) && Number(ref) <= last) return Number(ref);
  }
  if (!location.pathname.startsWith(siteRoot)) return 0;
  const page = location.pathname.slice(siteRoot.length).replace(/(^|\/)index\.html$/, "").replace(/\/$/, "");
  return Math.max(0, ids.indexOf(page));
}

const startN = itemFromUrl();
// The address in one form, the item's page: a printed code's #7 becomes 7/.
if (location.pathname !== pageOf(startN) || location.hash) history.replaceState(history.state, "", href(startN));
const saved = readSaved();
const resume = saved && saved.n === startN ? saved : undefined;

let current = startN;
const mapEl = document.getElementById("map")!;
// The map needs WebGL2, which a device can lack or have switched off (an old
// GPU, a blocked driver, a hardened browser mode): MapLibre then throws. The
// cards are the leaflet and work without it (docs/design/robustness.md).
let tmap: TrailMap | undefined;
let basemapChoice: BasemapChoice | undefined;
try {
  tmap = new TrailMap(mapEl, trail, lang, s, (n) => select(n), resume?.view);
  tmap.resting = () => restingPadding();
  // A demo's mark across the map (style.css, .demo-mark): on the map's picture, under what is marked on it.
  if (__THEMENWEG_DEMO__) {
    const word = s.demo.toLocaleUpperCase(lang);
    tmap.map.getCanvas().insertAdjacentHTML("afterend", `<div class="demo-mark" aria-hidden="true"><span data-word="${word}">${word}</span></div>`);
  }
  // First among the map's buttons, above the locate button (walking.ts).
  if (tmap.basemapCount > 1) basemapChoice = new BasemapChoice(tmap, trail, document.getElementById("map-tools")!);
} catch (e) {
  console.error(e);
  mapEl.replaceChildren();
  mapEl.classList.add("map-none");
  surface.dataset.map = "none";
  const note = document.createElement("p");
  note.className = "map-none-note";
  note.textContent = s.noMap;
  mapEl.append(note);
}
// The language toggle (a change reloads; where the visitor is has been saved first).
mountLanguage(trail, lang, () => saveNow());
// The bar at the top of the screen (docs/design/surface.md, The top bar).
const topBar = document.getElementById("top-bar")!;
mountTopBar(topBar, trail, lang, s, () => select(0));

// What is out of view, at the map's edge (docs/design/surface.md, Off screen):
// the selection first, so the visitor's mark is the one that moves aside.
const edges = tmap && new EdgeMarks(tmap.map, () => mapPadding(), () => [document.getElementById("map-tools"), document.getElementById("basemap-panel")]);
const selectionMark = tmap && edges?.add(
  {
    size: EDGE_SELECTION,
    target: (shown) => tmap.selectionOutside(shown),
    paint: (canvas, deg, arrowLeft) => paintEdgeSelection(canvas, current, deg, arrowLeft),
    tap: () => tmap.reveal(current, mapPadding()),
  },
  "",
);

// Walking help (docs/design/surface.md): the visitor's position on the map.
const here = new Here();
const walking =
  tmap && edges
    ? new Walking(tmap, here, {
        trail,
        tools: document.getElementById("map-tools")!,
        visible: () => mapPadding(),
        edges,
        s,
        lang,
      })
    : undefined;
// Location lasts for the tab: a reload, or the tab back after screen-lock, finds it on.
here.onChange((what) => {
  if (what !== "state") return;
  if (here.state === "on") session.set("here", "on");
  if (here.state === "denied") session.set("here", "");
});

// Dev servers only: the map and walking help on window, for agents' scripted checks in a headless browser.
if (import.meta.env.DEV) Object.assign(window, { __map: tmap?.map, __here: here, __walking: walking });

// --- sheet geometry --------------------------------------------------------

const portrait = () => !sideBySide.matches;
/** Scroll offset at which the card's top reaches the top of the sheet (full extent). */
const fullExtent = () => spacer.offsetHeight;
/** Screen y of the card's top edge. */
function cardTop(): number {
  return portrait() ? card.getBoundingClientRect().top : 0;
}
function setCardTop(y: number, smooth = false) {
  if (!portrait()) return;
  const top = sheet.getBoundingClientRect().top;
  const target = Math.max(0, Math.min(fullExtent(), top + fullExtent() - y));
  sheet.scrollTo({ top: target, behavior: smooth && !reduceMotion.matches ? "smooth" : "auto" });
}

/** Screen y where the map stops showing (portrait): the card's top, or the sheet's once the card's text scrolls under its head. */
function mapBottom(): number {
  return Math.max(cardTop(), sheet.getBoundingClientRect().top);
}

/**
 * The map's height above a raised sheet at which the map's buttons are out
 * of it (docs/design/surface.md, Controls). They slide out over the stretch
 * just above it, SLIDE tall.
 */
const MAP_STRIP = 140, SLIDE = 48;
const attribution = document.querySelector<HTMLElement>(".maplibregl-ctrl-top-right");
const tools = document.getElementById("map-tools")!;
/** Map kept clear at the top for the attribution. */
const mapTop = () => (attribution ? attribution.offsetTop + attribution.offsetHeight : 0) + 8;
/** How far out the map's buttons have slid: 0 (in place) to 1 (gone). */
function controlsOut(): number {
  if (!portrait()) return 0;
  return Math.min(1, Math.max(0, (MAP_STRIP + SLIDE - (mapBottom() - topBar.offsetHeight)) / SLIDE));
}

/**
 * The part of the map the sheet leaves visible, as MapLibre padding: the view
 * that counts for the in-view test (docs/design/surface.md, Camera), clear of
 * the attribution, which stays however high the sheet.
 */
function mapPadding() {
  if (!portrait()) return { top: mapTop(), bottom: 24, left: 24, right: 24 };
  return { top: mapTop(), bottom: viewH() - mapBottom() + 16, left: 24, right: 24 };
}

/**
 * The part of the map the sheet leaves visible at its peek, whatever its
 * height now: where the sheet comes to rest on "Next" at a card's end, and
 * the view whose scale a selection gets (TrailMap.resting).
 */
function restingPadding() {
  if (!portrait()) return mapPadding();
  return { ...mapPadding(), bottom: (peekHeight() || 120) + 16 };
}

/**
 * Screen y where the text being read begins: under the head where it is
 * sticky; where it isn't (side by side on a short screen, style.css), the
 * head scrolls away with the text.
 */
function readTop(): number {
  const top = sheet.getBoundingClientRect().top;
  return headSticky() ? top + head.offsetHeight : Math.max(top, head.getBoundingClientRect().bottom);
}
const headSticky = () => getComputedStyle(head).position === "sticky";

/**
 * What the visitor last saw: the sheet, the scroll in the card, the middle
 * of the visible map. It outlives a change of layout (a phone turned) until
 * the new layout is in place and the map has taken its new size, so the new
 * layout can carry over the map's middle (carryOver).
 */
let seen: Seen | undefined;
function noteSeen() {
  const layout = portrait() ? "sheet" : "side";
  if (surface.dataset.layout !== layout) return;
  const view = tmap?.seen(mapPadding());
  if (tmap && !view) return;
  seen = {
    sheetTop: portrait() ? Math.max(0, cardTop()) / viewH() : 0,
    at: sheetAt(),
    inner: Math.max(0, sheet.scrollTop - (portrait() ? fullExtent() : 0)),
    view,
    layout,
  };
}

/** The sheet as a layout starts it (docs/design/surface.md, Depth); without a map there is only the card, half open. */
function startSheet() {
  setPeek();
  sheet.scrollTop = portrait() ? peekAt : 0;
  if (!tmap) setCardTop(viewH() * 0.5);
}

/** Back in the tab, or the phone turned (docs/design/surface.md, State). */
function carryOver(s: Seen) {
  const turned = s.layout !== surface.dataset.layout;
  if (turned) startSheet();
  else if (!portrait()) sheet.scrollTop = s.inner;
  else if (s.inner > 0) sheet.scrollTop = fullExtent() + s.inner;
  else if (s.at) sheet.scrollTop = s.at === "peek" ? peekAt : 0;
  else setCardTop(s.sheetTop * viewH());
  if (!tmap) return;
  if (s.view) tmap.show(s.view, mapPadding());
  if (turned) tmap.reveal(current, mapPadding());
}

/**
 * The peek's height (docs/design/surface.md, Depth): down through the body's
 * [data-peek] row (content/context.ts) to the first line below it, cut
 * mid-letter; never less than the head over the scroll marker.
 */
function peekHeight(): number {
  const first = body.firstElementChild as HTMLElement | null;
  if (!first) return head.offsetHeight;
  const top = card.getBoundingClientRect().top;
  const row = first.matches("[data-peek]") ? first : first.querySelector<HTMLElement>("[data-peek]");
  const below = row ? row.getBoundingClientRect().bottom : first.getBoundingClientRect().top;
  const mark = more.firstElementChild as HTMLElement;
  return Math.round(Math.max((cutBelow(below) ?? below + 8) - top, head.offsetHeight + mark.offsetHeight));
}
/**
 * Screen y at which the first thing below `y` in the body is visibly cut: a
 * line of text through the middle of its lowercase letters, a picture a few
 * pixels in. What stands beside the row (the recording's length) is not below it.
 */
function cutBelow(y: number): number | undefined {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof HTMLImageElement) {
      const r = node.getBoundingClientRect();
      if (r.height > 0 && r.top >= y - 1) return r.top + 12;
    } else if (node instanceof Text && node.data.trim()) {
      range.selectNodeContents(node);
      // The first line's box: the font's ascent and descent, so 0.6 down is mid-letter.
      const r = range.getClientRects()[0];
      if (r && r.height > 0 && r.top >= y - 1) return r.top + r.height * 0.6;
    }
  }
  return undefined;
}
/** --low sizes the spacer so that offset 0 is the lowest position; a sheet at its peek stays at it as the card changes. */
let peekAt = 0;
function setPeek() {
  const stay = sheetAt() === "peek";
  const low = Math.ceil(head.getBoundingClientRect().height) + (more.firstElementChild as HTMLElement).offsetHeight;
  root.style.setProperty("--low", `${low}px`);
  peekAt = Math.max(0, peekHeight() - low);
  if (stay) sheet.scrollTop = peekAt;
}
new ResizeObserver(setPeek).observe(head);
/**
 * A title longer than its two lines in the head is set smaller, down to
 * TITLE_LEAST of its size, before it is cut: cut, "Stadtrechtsurkunde von
 * 1296" lost its year.
 */
const TITLE_LEAST = 0.8;
function fitTitle() {
  const title = head.querySelector<HTMLElement>(".title");
  if (!title) return;
  title.style.fontSize = "";
  const size = parseFloat(getComputedStyle(title).fontSize);
  for (let f = 0.95; f >= TITLE_LEAST - 0.001 && title.scrollHeight > title.clientHeight + 1; f -= 0.05) title.style.fontSize = `${size * f}px`;
}
new ResizeObserver(fitTitle).observe(head);
void document.fonts.ready.then(fitTitle);
document.fonts.addEventListener("loadingdone", fitTitle);
/** The sheet at its peek, or at its lowest (portrait). */
function sheetAt(): "peek" | "low" | undefined {
  if (!portrait()) return undefined;
  if (Math.abs(sheet.scrollTop - peekAt) < 2) return "peek";
  return sheet.scrollTop < 2 ? "low" : undefined;
}
/** Minimised: the sheet at its peek or lower. */
const minimised = () => portrait() && sheet.scrollTop < peekAt + 4;

/**
 * Content still below the screen's edge: the card's last content, not the
 * end's padding under it (the marker stood on the whole "Next" button for a
 * strip of blank paper), nor the scroll's end, since a short card can rise
 * further over blank paper.
 */
const contentBottom = () => (end.lastElementChild ?? end).getBoundingClientRect().bottom;
function moreBelow() {
  const at = more.getBoundingClientRect().bottom;
  // Not over the end's button once its label and arrow show: the marker would hide the arrow, and the button says itself where the card goes on.
  const walk = end.querySelector(".walk")?.getBoundingClientRect();
  if (walk && (walk.top + walk.bottom) / 2 < at && walk.bottom > at) return false;
  return contentBottom() > at + 1;
}
function showMore() {
  more.classList.toggle("more-on", moreBelow());
}
new ResizeObserver(showMore).observe(body);

/** A tap on the scroll marker turns the page (docs/design/surface.md, Depth): the line at the marker comes up under the head. */
more.addEventListener("click", () => {
  if (!moreBelow()) return;
  const mark = more.firstElementChild!.getBoundingClientRect();
  const page = mark.top - readTop();
  const left = contentBottom() - mark.bottom;
  const rise = portrait() && sheet.scrollTop < fullExtent() ? fullExtent() - sheet.scrollTop : Infinity;
  const by = Math.round(Math.min(page, left, rise));
  if (by > 0) sheet.scrollBy({ top: by, behavior: reduceMotion.matches ? "auto" : "smooth" });
});

// The hop: the sheet bounces up and back, it moves and there is more.
const up = "cubic-bezier(.25,.7,.45,1)", down = "cubic-bezier(.55,0,.75,.45)";
const hopFrames = (from: number) => [
  { transform: "translateY(0)", opacity: 1, offset: from, easing: up },
  { transform: "translateY(-18px)", offset: from + (1 - from) * 0.31, easing: down },
  { transform: "translateY(0)", offset: from + (1 - from) * 0.6, easing: up },
  { transform: "translateY(-5px)", offset: from + (1 - from) * 0.79, easing: down },
  { transform: "translateY(0)", offset: 1 },
];
/** Minimised, with more to show: the hop has something to say. */
const mayHop = () => minimised() && moreBelow() && !reduceMotion.matches;

// --- selection ---------------------------------------------------------------

function render(n: number) {
  const parts = renderCard(trail, n, lang, s, href);
  head.innerHTML = parts.head;
  body.innerHTML = parts.body;
  end.innerHTML = parts.end;
  card.dataset.n = String(n);
  fitTitle();
  setPeek();
  showMore();
  player.show(parts.track);
  card.setAttribute("aria-label", parts.label);
  walking?.select(n);
  if (selectionMark) edges?.label(selectionMark, n ? s.showStation.replace("{n}", String(n)) : s.showTrail);
  // A demo says so in the tab too (vite.config.ts, the page as built).
  const trailTitle = __THEMENWEG_DEMO__ ? `${tx(trail.items[0].title)} (${s.demo})` : tx(trail.items[0].title);
  document.title = n === 0 ? trailTitle : `${parts.label} – ${trailTitle}`;
}

function select(n: number, opts: { walk?: boolean; from?: number; fromHistory?: boolean; opened?: boolean } = {}) {
  if (n < 0 || n > last) return;
  const was = current;
  const changed = n !== was;
  // Minimised, the sheet hops as the card changes (docs/design/surface.md, Depth).
  const wasMinimised = minimised();
  current = n;
  render(n);
  const hop = changed && !opts.walk && wasMinimised && mayHop();
  if (changed && !reduceMotion.matches) {
    const dir = opts.from ?? Math.sign(n - was);
    const slideIn = [
      { transform: `translateX(${dir * 40}px)`, opacity: 0.35, easing: "cubic-bezier(.2,.7,.3,1)" },
      { transform: "none", opacity: 1 },
    ];
    // The hop follows the slide, in one animation: both move the card's transform.
    const slideAndHop = [{ ...slideIn[0], offset: 0 }, ...hopFrames(0.3)];
    card.animate(hop ? slideAndHop : slideIn, { duration: hop ? 740 : 220 });
  }
  // Each station change is a history entry: Back steps back through the cards.
  if (changed && !opts.fromHistory) history.pushState(null, "", href(n));

  if (!portrait()) sheet.scrollTop = 0;
  // The one transition the site initiates: walk on, sheet down to its peek.
  else if (opts.walk) sheet.scrollTo({ top: peekAt, behavior: reduceMotion.matches ? "auto" : "smooth" });
  // Otherwise the sheet stays where the visitor had it; if they were reading
  // inside the previous card, the new one starts at its top.
  else if (sheet.scrollTop > fullExtent()) sheet.scrollTop = fullExtent();

  // Walking on, the sheet is on its way down: the view is the one above the peek.
  const padding = opts.walk ? restingPadding() : mapPadding();
  tmap?.select(n);
  // After the reveal has begun, so the move it makes raises no marks on its way.
  tmap?.reveal(n, padding, was, opts.opened);
  edges?.place(true);
  save();
}

card.addEventListener("click", (e) => {
  const go = (e.target as Element).closest<HTMLElement>("[data-go]");
  // A link opened in a new tab or window is the browser's.
  if (!go || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const n = Number(go.dataset.go);
  // From the overview's card (its list, "Start at 1"), a station is opened on its own (docs/design/surface.md, Camera).
  select(n, { walk: go.dataset.walk === "1", opened: current === 0 && n > 0 });
});

// Back/Forward through those entries, or a #<id> typed or followed in the same tab, which then takes the item's page.
const fromUrl = () => {
  const n = itemFromUrl();
  if (n !== current) select(n, { fromHistory: true, from: Math.sign(n - current) });
  if (location.hash) history.replaceState(history.state, "", href(n));
};
addEventListener("popstate", fromUrl);
addEventListener("hashchange", fromUrl);

addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target as HTMLElement;
  if (t.closest("input, textarea, select, .maplibregl-canvas, [role=separator]")) return;
  if (e.key === "ArrowRight" && current < last) select(current + 1, { from: 1 });
  else if (e.key === "ArrowLeft" && current > 0) select(current - 1, { from: -1 });
});

// --- divider (side by side) ------------------------------------------------------

{
  const KEY = "side-width";
  let wanted = Number(store.get(KEY)) || 0; // 0: the default share
  const apply = () => {
    const width = surface.clientWidth;
    const w = wanted ? clampCard(wanted, width) : cardDefault(width);
    const { min, max } = cardLimits(width);
    root.style.setProperty("--side-w", `${w}px`);
    divider.setAttribute("aria-valuemin", String(min));
    divider.setAttribute("aria-valuemax", String(max));
    divider.setAttribute("aria-valuenow", String(w));
    return w;
  };
  const layout = () => {
    divider.hidden = portrait();
    surface.dataset.layout = portrait() ? "sheet" : "side";
    apply();
  };
  layout();
  addEventListener("resize", apply);
  // A turn of the phone (carryOver). The map takes its new size first, or it
  // would be measured at its old one.
  sideBySide.addEventListener("change", () => {
    const was = seen;
    layout();
    requestAnimationFrame(() => {
      tmap?.map.resize();
      if (was) carryOver(was);
      placeTools();
    });
  });

  let dragging = false;
  divider.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    divider.setPointerCapture(e.pointerId);
    surface.classList.add("resizing");
  });
  divider.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    wanted = e.clientX - surface.getBoundingClientRect().left;
    wanted = apply(); // hold the limit, so dragging back starts from it
  });
  const stop = () => {
    if (!dragging) return;
    dragging = false;
    surface.classList.remove("resizing");
    store.set(KEY, String(wanted));
  };
  divider.addEventListener("pointerup", stop);
  divider.addEventListener("pointercancel", stop);
  divider.addEventListener("dblclick", () => {
    wanted = 0;
    apply();
    store.set(KEY, "");
  });
  divider.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 80 : 24;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const { min, max } = cardLimits(surface.clientWidth);
    const now = sheet.offsetWidth;
    wanted = e.key === "Home" ? min : e.key === "End" ? max : now + (e.key === "ArrowLeft" ? -step : step);
    wanted = apply();
    store.set(KEY, String(wanted));
  });
}

// --- the head: dragging it does what scrolling does (portrait, docs/design/surface.md, Depth)
// Touch already scrolls the sheet natively; this gives a mouse the same grip.

const headControls = "button, a, select, input, label";
/** A mouse drag on the head just ended: the click it ends in is not a tap. */
let dragged = false;
head.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || e.button !== 0 || !portrait()) return;
  if ((e.target as Element).closest(headControls)) return;
  e.preventDefault();
  const y0 = e.clientY, s0 = sheet.scrollTop;
  dragged = false;
  head.setPointerCapture(e.pointerId);
  surface.classList.add("dragging-sheet");
  const move = (ev: PointerEvent) => {
    if (Math.abs(ev.clientY - y0) > 4) dragged = true;
    sheet.scrollTop = s0 - (ev.clientY - y0);
  };
  const up = () => {
    head.removeEventListener("pointermove", move);
    head.removeEventListener("pointerup", up);
    head.removeEventListener("pointercancel", up);
    surface.classList.remove("dragging-sheet");
  };
  head.addEventListener("pointermove", move);
  head.addEventListener("pointerup", up);
  head.addEventListener("pointercancel", up);
});

// A tap on the head beside its controls hops (docs/design/surface.md, Depth).
head.addEventListener("click", (e) => {
  if (dragged) return void (dragged = false);
  if ((e.target as Element).closest(headControls)) return;
  if (mayHop()) card.animate(hopFrames(0), { duration: 520 });
});

// --- saving where the visitor was ---------------------------------------------------

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 250);
}
function saveNow() {
  noteSeen();
  if (!seen) return;
  const data: Saved = { n: current, ...seen };
  session.set(SAVE_KEY, JSON.stringify(data));
}
sheet.addEventListener("scroll", save, { passive: true });

// The map's buttons ride above the sheet's top edge (portrait), within reach of a thumb,
// and the controls give the strip above a raised sheet to the map (MAP_STRIP).
function placeTools() {
  root.style.setProperty("--card-top", `${Math.round(portrait() ? cardTop() : viewH())}px`);
  const out = controlsOut();
  root.style.setProperty("--tools-out", `${Math.round(out * (tools.offsetHeight + 22))}px`);
  surface.dataset.controls = out >= 1 ? "out" : "";
  if (out > 0) basemapChoice?.close();
  showMore();
  edges?.place();
  noteSeen();
}
sheet.addEventListener("scroll", placeTools, { passive: true });
addEventListener("resize", placeTools);
new ResizeObserver(placeTools).observe(head);
tmap?.map.on("move", noteSeen);
tmap?.map.on("moveend", save);
// Phones discard tabs after screen-lock; hidden is the last reliable moment.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden") return;
  clearTimeout(saveTimer);
  saveNow();
});

// --- start ----------------------------------------------------------------------------

// Location comes back in the tab where it was on, only where the browser has
// already allowed it: no prompt without a tap. The map stays where it was.
if (walking && session.get("here") === "on") {
  void Here.granted().then((ok) => ok && here.start(false));
}

render(current);
requestAnimationFrame(() => {
  setPeek();
  tmap?.select(current);
  edges?.place(true);
  if (resume) carryOver(resume);
  else {
    // Arriving (QR code, link, first visit).
    startSheet();
    tmap?.frame(current, mapPadding());
  }
  requestAnimationFrame(placeTools);
});
