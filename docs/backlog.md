# Backlog

## Purpose

A website for a trail with stations, for visitors who are not trained on it and use it for maybe two to four hours in their lives. The ways it is used (planning at home, finding the way between stations, reading or listening at a station, arriving mid-trail from a sign's QR code, among others) flow into each other without jarring. The map lets the half of people who are weak at reading maps find their way physically, with GPS. Others can fork it for their own trails.

## Situation

- Most trail websites navigate between a map for the overview, a map for finding the way and a page per station, while the visitor needs to keep track of where things are. That is jarring enough that a single image or PDF still competes with them.
- Themenweg is public: the maintainer shares and demonstrates it as part of his portfolio, and it is to grow into a framework others fork for their own trails.
- Forkers have an environment like the maintainer's (Claude Code, Opus or better): a fork is filled and changed by an AI with its person beside it.
- Engine in `src/`, a trail in `trails/<id>/`: the trail folder is the fork interface (docs/design/trail-content.md).
- The demo trail, `demo/rheinfall/`, is a mock trail; what its content rests on: `demo/rheinfall/docs/README.md`.
- Map: swisstopo, free, no key, attribution required, fair use (their example: 20,000 users a day). Raster WMTS in EPSG:3857 (pixelkarte-farbe, -grau, swissimage) is the classic look; vector styles (basemap, lightbasemap, imagerybasemap at vectortiles.geo.admin.ch) are the alternative.
- Stack: Vite, TypeScript, MapLibre GL, a static build. MapLibre GL needs WebGL2, which sets the floor at iOS 15. Publishing: README.md.

## Versions

Versions 1 to 5 are built: docs/backlog.done.

### 6. Framework check — someone else can fork it for their trail

### 7. Offline — tiles and content survive dead spots

## Later, unordered

- Report a problem: a failure on a visitor's phone reaches nobody today (docs/design/robustness.md). The maintainer accepts a report link in principle, and at first it could go directly to GitHub as an issue, which needs an account and is public: that limits who reports and what a report can carry (no position).
- A station opened on a raster map is blurred: `close()` in src/app/map.ts stops at the basemap's `maxzoom` so that its tiles aren't enlarged, but MapLibre takes 256 px tiles one level above the map's own zoom, so the Landeskarte (tiles to 17) is already drawn at twice its size at map zoom 17 (measured on a trail in Birr: 0.40 m a pixel from tiles of 0.81). Sharp would be one level further out, which every trail with such a basemap would show at every station; that is to be looked at on a phone before it is chosen.
- Wildlife integration: bird watching, sightings, species information.
- Seasonal content: what is to be seen now (a bird's arrival in spring, the weeks a flower carpets a slope). Closures, keys, opening days and events need the same validity in time (docs/catalogue.md, Opening hours, keys, closures, events).
- Notices: "Placard missing, will be replaced in spring." The ground differs from the card for a while; a notice can concern a station, a leg or the whole trail. Thoughts on placement, a start for whoever designs it: below an optional scroll a notice is as good as hidden; the space above the card takes an inserted line without touching the head's design.
- Route variants and stages: shorter loops, branches, a long trail walked in stages; one route per trail so far (docs/catalogue.md, Route variants). A loop whose publisher says to start at any station, in either direction, is met where visitors arrive, often between two stations far from the first; the walk runs from station 1 in one direction, so the overview's start, "Next" and the time for the rest of the walk describe a walk the visitor isn't taking, and renumbering would contradict the publisher's own numbers.
- Several trails of one publisher, and trails that share ground: one build makes one trail's site, where such trails would show each other's stations nearby.
- The route as a GPX or KML file, so that the tour portals that list a trail and its site share one track.
- Walking time from where the visitor is: what is left to the next station or the trail's end, at the fixed pace of the precomputed times (docs/design/trail-content.md, route.geojson). Which station is "the next" is the problem of One and a half stations selected (Open). A visitor off the route needs a time from anywhere, which may want a pathing grid precomputed at build time rather than routing on the phone.
- A live distance or arrow from where the visitor stands to a station. It was taken out for its problems, and a solution to them brings it back: the site can't tell which station the visitor is heading for (One and a half stations selected, Open); in the maintainer's view the distance matters little on the walk and not at all elsewhere; testers were confused by a distance in the card beside another at the map's edge. The route, the visitor's dot and the legs' lengths in the head answer part of what it would; a scale on the map might answer more.
- A static map image generated at build time (tiles over the trail's extent, the route and numbered stations, attribution in the image): what the map's place shows where a device can't run the map (docs/design/robustness.md), the preview image of a shared link, the page without JavaScript, the printable view's map (below).
- A printable view: the trail on paper, the fallback beside the phone that trails commonly offer as a printable map or flyer.
- Getting away: from the current location to the nearest way off the trail or to public transport; "the next train I can reasonably catch".

## Open

- One and a half stations selected. A visitor may keep card 14 open until they reach 15, or switch to 15 on finishing 14 and then walk there; some use only the map. The site can't tell "what I am reading" from "where I am heading", and whatever depends on the station walked to inherits that. The card's head gives the legs on both sides of its station for that reason (docs/design/surface.md, Distances and times). On the map the leg emphasised is the one leading on from the selection, unless walking help finds the visitor on the leg into it.
- Where route.geojson is one ordered line rather than one line per leg (a route not written by `route-trail.py`, or written before it wrote one per leg), `build/legs.ts` derives the legs from that line: its points are never merged, so a stretch walked twice is two strands, joined only through the line's order. A station whose nearest point lies on such a stretch can be attached to the pass of another leg; its legs then run along the line through that other pass, longer than walked, and `route-trail.py verify` flags them. Running `route` again writes the route per leg.
- Whether the site counts use, without cookies: GitHub Pages gives no logs, so whether a station's audio is played, or anything a card offers is used, stays unknown without it.
- The demo has no recordings: Wikimedia Commons holds no sound of the falls, only videos (a sound track could be cut from one under its licence), and LibriVox no reading of Mörike's "Am Rheinfall".
- The demo's German speech has not been checked for sentences the multilingual voice reads in English (docs/design/trail-content.md, Making the speech): no recognizer has run over the files.
- README.md, the repository's public landing, does not link to the published site.
- Code without a caller since the way from the visitor left the card's head: `onLine`'s `ahead` and `was` (with `JUMP_COST` and `pointAt`) and its `along` and `length` in `src/app/geo.ts`, and the tests in `src/test/geo.test.ts` that exercise them. `distanceToTrail` and `nearestOnTrail` in `map.ts` walk the same points; the waymark is drawn in `card.ts` and again in `on-map.ts`.
- What a trail's look can't reach from its folder (docs/design/trail-content.md, theme.css): how the map draws the route (a broken line in `accent` on white, where a printed map may have a solid one) and the selection (`accentDark`); the order of a card's blocks, so a printed front, a title panel over a photo, is approximated; the waymark on the map and at its edge, where the trail's `mark` stands in the card. A picture the theme places, or the `mark`, has no text for screen readers; the footer's logos have one.
