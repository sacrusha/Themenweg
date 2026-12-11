// The card for one item: head (always visible), body, end.
// The head and the end are the shell's; the body is the content framework's
// (content/, docs/design/layers.md), given the item and what the shell has
// prepared for it (content/context.ts). Pure rendering, also at build time
// for the pages' markup (vite.config.ts); main.ts wires the links (data-go =
// item number to select, data-walk = the site-initiated "walk on" that also
// collapses the sheet).

import type { Trail } from "./trail-types.ts";
import { formatDistance, type Strings } from "./strings.ts";
import { pickAudio } from "./player.ts";
import { machineNote, textFor } from "./language.ts";
import { attr, esc } from "./html.ts";
import type { BodyRenderer, Track } from "./content/context.ts";
import { renderBody } from "./content/body.ts";
import { dataCredits } from "./credits.ts";
import { legFigures, renderWayRest, renderWayStrip, wayAt } from "./way.ts";

export interface CardParts {
  /** The item's audio, for the shell's player (the card's views, the lock screen). */
  track?: Track;
  head: string;
  body: string;
  end: string;
  label: string;
}

/** An item's address: its page, as a path from the page the card is on or from the host's root. */
export type Href = (n: number) => string;

/** A link to item k: a link for the browser (a new tab, a copied address, no script), a selection for main.ts. Not draggable, so a drag from it moves the sheet. */
const goLink = (href: Href, k: number, cls: string, inner: string, extra = "") =>
  `<a class="${cls}" href="${attr(href(k))}" data-go="${k}"${extra} draggable="false">${inner}</a>`;

export function renderCard(trail: Trail, n: number, lang: string, s: Strings, href: Href, body: BodyRenderer = renderBody): CardParts {
  const tx = textFor(trail, lang);
  const item = trail.items[n];
  const last = trail.items.length - 1;
  const next = n < last ? trail.items[n + 1] : undefined;

  // The head is short of room: the short title where the language has one,
  // else that language's title; only a title missing in the language falls
  // back to the source's (docs/design/trail-content.md, station.json).
  const short = item.shortTitle[lang] ?? (item.title[lang] ? item.title[lang] : tx(item.shortTitle) || tx(item.title));
  // The trail's own mark stands for the trail where it has one, else the waymark.
  const mark = trail.mark ? `<img class="mark" src="${attr(trail.mark)}" alt="" />` : "";
  const heading =
    n === 0
      ? `${mark ? `<span class="badge-mark" aria-hidden="true">${mark}</span>` : `<span class="badge" aria-hidden="true">${trailGlyph}</span>`}${esc(short)}`
      : `<span class="sr">${s.station} ${n}${s.colon}</span>${esc(short)}`;

  // The head's row for moving along the trail (docs/design/surface.md, Depth): on a station its way strip.
  let orient: string;
  if (n === 0) {
    const first = trail.items[1];
    // "10 Stationen" over "ca. 3,5 km", or the length the publisher states: the line breaks between the halves.
    const size = tx(trail.lengthStated) ? esc(tx(trail.lengthStated)) : trail.length ? `${s.approx} ${formatDistance(trail.length, lang, s)}` : "";
    orient = `
      <span class="orient-info"><span>${s.stationCount.replace("{n}", String(trail.items.length - 1))}</span>${size ? `<span>${size}</span>` : ""}</span>
      ${goLink(href, 1, "go go-next", `<span>${s.startAt} 1</span>${chevron}`, ` aria-label="${attr(`${s.startAt} ${s.station} 1: ${tx(first.title)}`)}"`)}`;
  } else {
    orient = renderWayStrip(trail, n, lang, s, tx, { glyph: trailGlyph, prev: chevronLeft, next: chevron, href });
  }

  const label = n === 0 ? tx(item.title) : `${n} · ${tx(item.title)}`;
  const audio = pickAudio(trail, item, lang);
  // The lock screen cuts a long name off too.
  const track: Track | undefined = audio && { url: audio.url, label: n === 0 ? short : `${n} · ${short}`, art: item.images[0]?.url };

  const head = `
    <div class="grabber" aria-hidden="true">${__THEMENWEG_DEMO__ ? `<span class="demo-tag">${s.demo}</span>` : ""}</div>
    <nav class="orient${n > 0 ? " way-strip" : ""}" aria-label="${attr(s.stations)}">${orient}</nav>
    <h1 class="title">${heading}</h1>`;

  // The station list is navigation, the shell's; the overview's body places it.
  const stations =
    n === 0
      ? `<ol class="station-list">${trail.items
          .slice(1)
          .map((st) => {
            const sub = trail.stationFields.map((f) => tx(st.fields[f.key])).find(Boolean);
            return `<li>${goLink(href, st.n, "station-link", `
        <span class="badge badge-small" aria-hidden="true">${st.n}</span>
        <span><span class="station-link-title">${esc(tx(st.title))}</span>${sub ? `<span class="station-link-sub">${esc(sub)}</span>` : ""}</span>
      `)}</li>`;
          })
          .join("")}</ol>`
      : "";
  const wayRest = n > 0 ? renderWayRest(trail, n, s, tx) : "";
  const bodyHtml = body({ trail, item, lang, tx, s, track, machineNote: machineNote(trail, item, lang, s), stations, wayRest });

  let end = "";
  if (next) {
    // The leg on once more, where the visitor sets out on it after reading (docs/design/surface.md, Distances and times).
    const leg = wayAt(trail, n).on;
    const figures = leg ? legFigures(leg, lang, s).join(" · ") : "";
    end = goLink(href, n + 1, "walk", `
      <span class="walk-label">${n === 0 ? `${s.startAt} 1` : s.next}${figures ? ` · ${figures}` : ""}</span>
      <span class="walk-target"><span class="walk-n">${n + 1}</span> ${esc(tx(next.title))}</span>
      <span class="walk-arrow" aria-hidden="true">→</span>
    `, ` data-walk="1"`);
  } else {
    end = goLink(href, 0, "walk walk-quiet", `<span class="walk-target">${s.toOverview}</span>`);
  }

  // The sources of the trail's data, then the engine's own mark: last on the overview, below the trail's footer.
  if (n === 0) end += dataCredits(trail, lang, s) + `<p class="made-with">${s.madeWith} <a class="themenweg" href="${attr(s.madeWithUrl)}" target="_blank" rel="noopener">${trailGlyph}Themenweg</a></p>`;

  return { track, head, body: bodyHtml, end, label };
}

// The viewBox ends at the stroke's ink, so the buttons' gaps alone set the
// spacing and the chevron centres on the letters.
const chevron = `<svg class="chev" viewBox="5 2 7 12" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const chevronLeft = `<svg class="chev" viewBox="4 2 7 12" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// A waymark: a path between three posts.
export const trailGlyph = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 19c3-1 4-5 8-6s5-5 8-8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3 3.2"/><circle cx="4" cy="19" r="2.2" fill="currentColor"/><circle cx="12" cy="13" r="2.2" fill="currentColor"/><circle cx="20" cy="5" r="2.2" fill="currentColor"/></svg>`;
