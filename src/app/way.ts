// The way at a station (docs/design/surface.md, Distances and times): the leg
// into it, the leg on, and what is left of the walk. The head's strip, the
// line that opens a station's body and "Next" at the card's end read the same
// figures.

import type { Leg, Localized, Trail } from "./trail-types.ts";
import { formatDistance, formatMinutes, type Strings } from "./strings.ts";
import { attr, esc } from "./html.ts";

/** The legs at item n: into it from the stop before, on to the stop after. The walk's start and end are stops where they lie apart (trail-types.ts, Leg). */
export function wayAt(trail: Trail, n: number): { into?: Leg; on?: Leg } {
  return { into: trail.legs.find((l) => l.to === n), on: trail.legs.find((l) => l.from === n) };
}

/** A leg's length and walking time as shown. No time where the route has no heights, nor for a few steps, where "1 min" says nothing. */
export function legFigures(leg: Leg, lang: string, s: Strings): string[] {
  const time = leg.minutes !== undefined && leg.length >= 50 ? formatMinutes(leg.minutes, 1) : "";
  return [formatDistance(leg.length, lang, s), time].filter(Boolean);
}

/**
 * The rounded minutes from station n to the walk's end (the trail's end, else
 * the last station). Several legs are rounded to 5 minutes, as signposts round
 * totals, a single leg to the minute, as in the strip; never less than the
 * station after it gives, which the two roundings would otherwise allow. None
 * where no leg leads on or legs lack times.
 */
function minutesToEnd(trail: Trail, n: number): number | undefined {
  const legs = trail.legs.filter((l) => l.from >= n);
  if (!legs.length || legs.some((l) => l.minutes === undefined)) return undefined;
  const sum = legs.reduce((total, l) => total + l.minutes!, 0);
  if (legs.length === 1) return Math.max(1, Math.round(sum));
  return Math.max(5, Math.round(sum / 5) * 5, minutesToEnd(trail, n + 1) ?? 0);
}

/** What the strip is drawn with: the waymark, which marks the walk's start as on the map, and the chevrons of the buttons at its ends. */
export interface StripMarks {
  glyph: string;
  prev: string;
  next: string;
  /** An item's address, for the links to the stops (card.ts, Href). */
  href: (n: number) => string;
}

/** A stop at an end of the strip: what its button shows (nothing: the walk's end at a place of its own, which the map doesn't mark either), the item a tap selects, and what a screen reader calls it. */
interface Stop {
  mark: string;
  go?: number;
  name: string;
}

const LINE = `<i class="way-line"></i>`;
/** A figure stays with its unit where a narrow strip breaks the line. */
const unit = (t: string) => t.replace(/ (?=(?:k?m|min|h)\b)/g, "\u00a0");

/**
 * A station's way strip, the head's row for moving along the trail: the stop
 * before as a button, the leg from it, this station, the leg on, the stop
 * after as a button. A half is the link to its stop; this station stands in
 * the middle on every card. Where no leg leads to a stop, before station 1
 * and after the last, the half holds the overview.
 */
export function renderWayStrip(trail: Trail, n: number, lang: string, s: Strings, tx: (l?: Localized) => string, marks: StripMarks): string {
  const { into, on } = wayAt(trail, n);
  const last = trail.items.length - 1;
  const station = (k: number, side: "prev" | "next"): Stop => ({ mark: String(k), go: k, name: `${side === "prev" ? s.prevTo : s.nextTo} ${k}${s.colon}${tx(trail.items[k].title)}` });
  const start: Stop = { mark: marks.glyph, go: 0, name: s.start };
  const stop = (k: number, side: "prev" | "next"): Stop => {
    if (k === 0) return start;
    if (k <= last) return station(k, side);
    // The walk's end: back at its start, which is station 1 where no start lies apart, else a place of its own.
    if (trail.end === "start") return trail.start?.position ? start : station(1, side);
    return { mark: "", name: endPlace(trail, tx) };
  };
  const button = (side: "prev" | "next", look: "prev" | "next", content: string) =>
    `<span class="go go-${look}" aria-hidden="true">${side === "prev" ? marks.prev : ""}<span>${content}</span>${side === "next" ? marks.next : ""}</span>`;

  const half = (leg: Leg | undefined, side: "prev" | "next"): string => {
    if (!leg) {
      // The overview in the colours of the way back on either side: after the last station it is not the way on.
      const drawn = [button(side, "prev", esc(s.overview)), LINE];
      return `<a class="way-leg" href="${attr(marks.href(0))}" data-go="0" draggable="false"><span class="sr">${esc(s.overview)}</span>${(side === "prev" ? drawn : drawn.reverse()).join("")}</a>`;
    }
    const to = stop(side === "prev" ? leg.from : leg.to, side);
    const figures = legFigures(leg, lang, s);
    const mark = to.mark ? button(side, side, to.mark) : `<span class="way-end" aria-hidden="true"></span>`;
    const figs = `<span class="way-figs" aria-hidden="true">${figures.map((f, i) => `<span${i ? ` class="way-time"` : ""}>${unit(esc(f))}</span>`).join("")}</span>`;
    const drawn = [mark, LINE, figs, LINE];
    const inner = `<span class="sr">${esc(`${to.name}, ${figures.join(", ")}`)}</span>${(side === "prev" ? drawn : drawn.reverse()).join("")}`;
    return to.go === undefined ? `<span class="way-leg">${inner}</span>` : `<a class="way-leg" href="${attr(marks.href(to.go))}" data-go="${to.go}" draggable="false">${inner}</a>`;
  };

  return `${half(into, "prev")}<span class="way-here" aria-current="true"><span class="sr">${s.station} </span>${n}</span>${half(on, "next")}`;
}

/** The name of the walk's end where it is a place the trail names, not its start. */
function endPlace(trail: Trail, tx: (l?: Localized) => string): string {
  return trail.end && trail.end !== "start" ? tx(trail.end.name) : "";
}

/**
 * What is left of the walk from station n, as the line that opens the
 * station's body: the stations after it, the walking time to the walk's end
 * and the end's name; at the last station, that it is the last and where a
 * way on leads. "" on a trail without legs.
 */
export function renderWayRest(trail: Trail, n: number, s: Strings, tx: (l?: Localized) => string): string {
  if (!trail.legs.length) return "";
  const left = trail.items.length - 1 - n;
  const place = endPlace(trail, tx);
  let rest: string;
  if (left > 0) {
    // A walk back to its start is not named as that here: "back to the start" read at station 2 as the way just come.
    const minutes = minutesToEnd(trail, n);
    const count = left === 1 ? s.stationLeft : s.stationsLeft.replace("{n}", String(left));
    const time = minutes !== undefined ? `${s.approx} ${formatMinutes(minutes, 1)}` : "";
    rest = `${[count, time].filter(Boolean).join(" · ")} ${place ? s.toPlace.replace("{place}", place) : s.toTrailEnd}`;
  } else {
    // The way on from the last station is in the strip; the line says where it leads.
    const onTo = !wayAt(trail, n).on ? "" : trail.end === "start" ? s.onToStart : s.toPlace.replace("{place}", place);
    rest = [s.lastStation, onTo].filter(Boolean).join(" · ");
  }
  return `<p class="way-rest">${esc(rest)}</p>`;
}
