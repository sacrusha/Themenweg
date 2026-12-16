# The surface

The map, the sheet with the cards, and what lies on them: `src/app/`, whose code and comments say what each part does. This file holds what the code doesn't: what the parts are for, what testers, visitors and the maintainer found in use, and what is not known. What the screen as a whole is for is the product's purpose: docs/backlog.md.

Item 0 is the trail itself with its overview, items 1..n are the stations in walking order, and one item is selected. The sheet holds the selected item's card: over the map in portrait, where it scrolls up from a peek, and beside the map in landscape and on a desktop. The head is the top of the card.

## Situation

- In user tests, visitors did not discover that the sheet scrolls while it was minimised.
- A finger that brushes the map pans it, most often with older visitors.
- The site can't tell the station a visitor reads about from the one they are heading for, and some visitors use only the map (docs/backlog.md, One and a half stations selected).
- User feedback on an earlier head of the card: overwhelming and distracting. It had too many things vying for attention from one place, in four or more font settings and five colour combinations, six of them looking tappable.
- Models that worked on this screen misjudged more than once how people read a map. Most cases missed that people need little effort to infer a symbol from the part of it they see (markers and names that overlap were taken for unreadable). One missed that people read a similar symbol differently in a different context (the visible half of a bus pictogram was taken to read as a "5"). The maintainer's guess at the cause: the models applied the limits of their own image reading to people, who work from a continuous stream of images over time.

## The parts

### Objects

A station's marker stands where its sign stands. Visitors use the map to find the sign, not finding it frustrates, and the sign itself leads on to what it is about. That thing can lie elsewhere (a roof seen from the bridge the sign stands on), and a trail can give it as a shape, which the map draws (docs/design/trail-content.md, Objects). A second marker for the thing, as another trail's site has it, was judged wanting: the thing is not a dot. Where the thing is gone and the sign is all that remains, a mark like any other misleads, so it is drawn as gone, where it stood.

A station is often about several things. Drawn as one outline under one name ("Kirche St. Agatha, Pfarrhaus, Bunker"), they left the maintainer unable to tell which building was which; each thing has its own name. Some of what a station tells of lies beside its subject, the shed across the road from the villa, and drawn as the villa was, it weighed on the map as much. Such a thing is secondary (docs/design/trail-content.md, Objects): drawn only while its station is selected, as faint as other stations' objects, so the map gains no look to tell apart, and a lighter name tells it from theirs. The camera brings it into view as it does the neighbouring stations, as far as the station's scale allows, and doesn't zoom out for it (Camera).

An object's name is there to be read in full at a close zoom and to be taken for its own object's name, not a neighbour's or another of its station's. Further out, a name partly under a marker still shows that there is something to zoom in for. Its place is set per object in the trail's data and not searched for by the map: automatic placement pays on maps with more names than anyone can place, a trail has a few dozen objects, and an AI filling the folder can place each by looking.

### The way's level

The route is drawn over the whole basemap, so a stretch under a bridge or through a building looks like a crossing of what lies above. Such stretches are drawn faint. A map that draws roads as symbols draws them wider or narrower than they are, so a line walked on a bridge's sidewalk can lie beside the drawn road and be taken for a way beside the bridge instead of on it. For such a basemap a trail can give its own drawing of the leg. The data for both: docs/design/trail-content.md, route.geojson.

### Markers on one spot

One sign can serve two stations, which then share a position. Zooming can't separate their markers, so they are set side by side. Markers that are merely close overlap until the map is zoomed in: by the maintainer's reading partial overlap is fine, and full overlap may be too, given the head's buttons and the zoom (Not known). An earlier version moved neighbours aside for the selected marker.

### Arrival points

What they are for: docs/design/trail-content.md, Arrival points. A light basemap marks public transport faintly, so marking the stops that matter to the trail adds something there too. Hiding them where they touched a station's marker was tried and wasn't ideal; they now lie under the stations' markers.

### Bounds

A trail covers a small area, so the map is bounded to it with wide margins: a visitor new to the site otherwise ends up on a map that shows nothing of the trail. Margins that left out the part of the map under a raised sheet were too tight. The bounds hold the map's centre, not the whole view: holding the whole view zooms a tall screen in until the bounds fill its height, which cuts a larger trail off on a phone in portrait.

### Off screen

After a pan by accident (Situation), what the visitor was looking at is gone with no evident way back. While the selection or the visitor is out of view, a mark at the edge of the visible map points towards it, and a tap brings it back. A distance beside the mark's arrow confused testers, at a time when the card showed a distance of its own, and was taken out. The visitor's mark does what the locate button does (Not known).

### Depth

A visitor who doesn't find out that the sheet scrolls (Situation) can't read on, or get the card out of the map's way. What hints at it:

- The sheet opens at the peek, where the screen's edge cuts a line of text. Opened half way, it showed what looked like a complete card.
- "Weiterlesen ∨" at the cut line is a scroll marker, not a button. Testers tapped the word expecting a scroll, so a tap scrolls.
- The sheet bounces when a station is selected while it is at the peek or lower, and when the head is tapped.
- The handle at the top of the head; a drag on the head moves the sheet.

The hints are built for the peek, which is why the sheet starts there on arrival and after the phone is turned. If visitors still don't find the scroll, a visible button that opens and closes the sheet is the fallback thought of.

The sheet can rise to full extent on every card, a short one too, so its travel doesn't change from card to card.

What followed from the feedback on the head (Situation): the trail's name and the language choice moved to the top bar, the player moved down to the text it reads, and the title lost its number. The buttons to the stops before and after kept their colours, which are those of these stations' markers on the map. A weight of its own for the legs' lengths cost more as one more combination than it told apart.

### The top bar

The trail's name with its mark and the language choice: what belongs to the whole site, moved out of the card's head (Depth). The name leads to the overview. An earlier version offered the overview only at the first and the last station, and it proved too useful for that.

### Distances and times

A station's card is open while the visitor stands at the station, or while they walk to it, and the site can't tell which (Situation). The first needs the leg on, the second the leg into the station, so the head gives both: each leg's length and walking time, between the stops it joins. Testers read a time labelled "Gehzeit bis zum Ziel" among a station's details as the time to the next station; the head's layout now stands in for such a label, and the time to the walk's end stands with the number of stations left. The times are at one fixed pace, which a visitor scales for themselves, and from the figures shown they can derive what the site doesn't show, such as the walk in the other direction (docs/design/trail-content.md, route.geojson).

### Camera

What it is for: when a station is selected, the map does what a visitor with no experience of the site expects. What has been found:

- A map that moved on every selection felt jumpy. Where the selection is already in view, the visitor keeps track of where they were if nothing moves.
- A newcomer doesn't know yet what "selected" looks like and expects the station near the middle. A view with two marked stations far apart, at opposite edges, takes seconds to work out.
- A visitor who selects the next station and then walks there needs the way from the station before.
- A zoom-in the visitor doesn't agree with has to be undone each time, which quickly adds up to frustration.
- What counts as in view is the part of the map the sheet leaves visible: a camera that reckoned with the whole screen put stations under a raised sheet.
- A zoom-out, pan, zoom-in flight suits spread-out maps; a trail is local.

How the code weighs these: `src/app/map.ts` (`reveal`, `place`).

### Listening

Audio should be easy to discover for the visitors who need it. Who listens, in the maintainer's experience: children not yet reading confidently, pensioners, and in part groups, where one person tends to read aloud to the others. A prominent play button in the card's head was found distracting. The player now stands directly above the text it reads, subdued in looks, which puts it below the peek: a visitor who never finds out that the sheet scrolls misses it (Not known). Navigating to another card stops the audio, to avoid hearing one station while looking at another.

### Controls

The basemap choice was a row of named maps at the map's top, which overlapped the attribution. It is now the layers symbol that map apps use, beside the locate button, and opens pictures of the trail's basemaps: one tap more, behind a symbol visitors may not know (Not known).

### Landscape and desktop

The map beside the card, with a draggable divider whose limits are starting values (`src/app/layout.ts`). On a phone turned sideways the card's head took more than half the screen's height, so there it scrolls away with the card.

### Walking help

What it is for: the visitor sees on the map where they are and which way they face. With the route drawn and the visitor a dot on it, staying on the line takes little map reading.

- A map that turns with the visitor confuses adept map readers, and anyone more when the compass is off, which the site mostly can't tell (only iOS reports the compass's error). Turning was dropped.
- A map that follows the visitor moves by itself, which surprises, and away from the trail it shows nothing of the trail. Following was dropped. Accidental pans speak for it; the edge marks answer them (Off screen).
- Location is asked for on a tap of the locate button, since a page that asks on load tends to be refused by reflex. The button has one look: no established symbol was found for on and off. Location lasts for the tab, and closing the tab is the off.
- Facing is shown where it is known. Its error is shown only where the compass measures it (iOS): a made-up accuracy is worse than none.
- The visitor's dot lies over the station markers, where it otherwise disappeared. A look that changes near a marker flickers at the boundary. A dot more prominent than the stations dominated the map, as if the visitor's own position were what they came for.
- A visitor far from the trail (at home, at a railway station some kilometres off) is outside the bounds: the map shows the trail, their edge mark points towards them, and a line says how far away they are.

### State

A reload, a tab discarded after screen-lock and restored, or the phone's Back should cost the visitor nothing, so the tab keeps where they were. Selecting a station is navigation, and each selection is a history entry: Back that left the site would surprise. A turn of the phone starts the sheet as on arrival, for the hints' sake (Depth).

Each item has a page of its own, the overview at the site's address and a station at `<id>/` below it (docs/design/trail-content.md, Order and numbers), with its own title, description and preview picture and its card's markup in the source language: what a search engine indexes, what a shared link's preview shows, and what a browser reads before the script has arrived or without it. The script takes over whichever page it lands on and moves between items within it, loading no other page; the links between items are links, so a new tab or a copied address works as anywhere else. `#<id>` on any page names a station too and then gives way to its page's address. It is the form for printed codes: a publisher's redirect from its own address keeps it, where a path after that address survives only if the redirect passes paths on. The pages need a server that serves a folder's `index.html` at the folder's address, as Cloudflare Pages, GitHub Pages and the Apache under a CMS do (secrets/README.md, folder.&lt;target&gt;.env).

### Language

The choice is compact, the current code and a ∨, as Swiss government sites show it. Which language opens: docs/design/trail-content.md, Languages.

### Basemap

Which basemap opens is the trail's choice (docs/design/trail-content.md, trail.json). A national map such as swisstopo's Landeskarte says "this is ours, not Google", which a local audience appreciates, older visitors especially. A light map such as swisstopo's light basemap gives the route and the markers more contrast and marks bus and railway stations. The Landeskarte in full colour competes with what the trail draws on it: its red roads, violet boundaries and red names have the colours of a route in a warm accent, its white roads those of the route's white edge. Lighter and less saturated (a raster basemap's `paint`, docs/design/trail-content.md, trail.json) it is still recognisably the Landeskarte, and the route and the stations stand out; the demo's Landeskarte is toned so.

## Not known

- Whether visitors find out that the sheet scrolls: whether the cut line, "Weiterlesen" and the bounce are noticed, and whether they are enough.
- Whether those who need a card read aloud find the player below the peek. A second play button in the head would reach them.
- Whether a link to a station (a QR code at its sign) should land with the card at full extent: the visitor standing there wants the text. An arrival by `#<id>` comes from a printed code or a link from before the pages (State), so the site can tell it from a shared page.
- Which language a search engine keeps of a page: the markup is the source language's, but one that runs the script gets the language its browser asks for, or English where the trail has it and that is none of the trail's languages (docs/design/trail-content.md, Languages), a machine translation included.
- Whether audio should carry on, or go on to the next station's, when the visitor walks on.
- Whether the trail's name in the top bar reads as the way to the overview, and whether visitors look for the language at the top of the screen, away from the text it changes.
- Whether visitors recognise the layers symbol as the way to another map.
- Whether the edge marks are noticed and tapped after an accidental pan; whether the visitor's mark earns its place beside the locate button; whether the bounds are still needed now that there are edge marks.
- Whether the camera does what newcomers expect.
- What visitors make of things that overlap, which rests on the maintainer's reading and not on a trial: a name partly under a marker, a station's marker partly or wholly under the selection's, an arrival point under a station's marker, the number of an unselected station under the visitor's dot.
- Whether a station's shape reads as the thing to look at and its marker as where to stand, and whether a gone thing's outline reads as where something stood.
- Whether a secondary object, as faint as other stations' objects and told apart by its lighter name alone, reads as part of the selected station.
- Whether those who scan a code at each station, a new tab each time, mind tapping the locate button again.
- The divider's limits per aspect ratio, almost certainly different for the map's side and the card's.
- The scroll marker lies over the right end of a started recording's slider where that is at the screen's edge.
