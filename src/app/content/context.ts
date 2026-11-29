// The seam between the shell and the content framework (docs/design/layers.md).
//
// The shell owns the bar at the top of the screen, the card's head (the row
// for moving along the trail and the title), its end ("Next" and the
// engine's line), the map, the settings and audio. A body renderer owns what
// lies between: it gets the item and what the shell has prepared for it, and
// returns the body's HTML.
//
// What the shell relies on in a body:
// - Its first element is the lead. The peek (docs/design/surface.md, Depth)
//   shows it down through its `[data-peek]` row (the lead itself or inside
//   it) and cuts the next line; without such a row, the lead's first line is
//   the one cut. The shell's scroll marker lies over the cut line's right
//   end. At its lowest the sheet shows only a marker-high strip of the lead.
// - A `[data-go="n"]` button selects item n, as the shell's own buttons do.
// - A `.player[data-audio]` element is a view of the shell's audio
//   (player.ts binds it; content/player-view.ts is the framework's).

import type { Item, Localized, Trail } from "../trail-types.ts";
import type { Strings } from "../strings.ts";

/** A recording as the shell plays it: the card's controls, the lock screen. */
export interface Track {
  url: string;
  /** What the lock screen names it. */
  label: string;
  /** An image URL for the lock screen. */
  art?: string;
}

export interface BodyContext {
  trail: Trail;
  item: Item;
  lang: string;
  /** A trail text in the language shown, else the source language's. */
  tx: (l?: Localized) => string;
  /** The engine's own words in the language shown. */
  s: Strings;
  /** The item's audio in this language; none where it has none. */
  track?: Track;
  /** The note a machine-translated text opens with, or "". */
  machineNote: string;
  /** Item 0 only: the station list, the shell's navigation, for the body to place. */
  stations: string;
  /** A station only: what is left of the walk, in one line (way.ts), the shell's, for the body to place. "" on a trail without legs. */
  wayRest: string;
}

export type BodyRenderer = (ctx: BodyContext) => string;
