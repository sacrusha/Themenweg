// The bar at the top of the screen (docs/design/surface.md, The top bar): the
// trail's name with its mark, which opens the overview, and the language choice.

import type { Trail } from "./trail-types.ts";
import type { Strings } from "./strings.ts";
import { languageRow, textFor } from "./language.ts";
import { attr, esc } from "./html.ts";
import { trailGlyph } from "./card.ts";

export function mountTopBar(bar: HTMLElement, trail: Trail, lang: string, s: Strings, toOverview: () => void) {
  // The trail's name as a brand where it has one, else its title; its own mark, else the waymark.
  const name = trail.brandName ?? textFor(trail, lang)(trail.items[0].title);
  const mark = trail.mark ? `<img class="mark" src="${attr(trail.mark)}" alt="" />` : trailGlyph;
  bar.innerHTML = `<button class="brand" aria-label="${attr(`${s.overview}${s.colon}${name}`)}">${mark}<span class="brand-name">${esc(name)}</span></button>${languageRow(trail, lang, s)}`;
  bar.querySelector(".brand")!.addEventListener("click", toOverview);
}
