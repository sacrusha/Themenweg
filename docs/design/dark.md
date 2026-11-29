# Dark

## Purpose

The site follows the visitor's preference: on a device set to dark they get a dark site.

## Situation

- Some browsers darken pages by their own rules (docs/design/robustness.md).
- A trail's colours often come from print, which has no dark version, and basemaps are mostly light.
- The screen is used outdoors, in sun.

## How the site meets it

- The map is neither inverted nor dimmed in dark. Dimming was considered and dropped.
- What sits on the map (the route, the markers, the visitor's dot) is painted on canvas, as the map is, from colour tokens that are the same in both schemes (src/app/on-map.ts). A browser that darkens pages by its own rules leaves canvas alone, so these stay as they are drawn there too.
- A trail gives no dark colours: where the accent is text or a line on the dark ground, the engine uses `accent` if it reads there, else lightens it until it does (src/app/main.ts). A trail's `theme.css` that sets colours of its own gives their dark values (docs/design/trail-content.md, theme.css).

## Not known

- How the dark look holds in daylight, for a phone set to dark all day.
- Whether swisstopo offers a dark style of its vector basemap; the site would need a basemap field for a dark variant to use one.
