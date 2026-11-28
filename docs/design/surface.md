# The surface

## Purpose

One screen for every way the site is used, without mode switches: planning at home, walking between stations, reading at a station, reading through afterwards, arriving mid-trail from a sign's QR code. The visitor is untrained and uses the site for a few hours in their life; what they have built up (where they are, what is around, where they were reading) should survive every interaction. The map is the spatial anchor and stays on screen.

## Situation

- Trail websites fail by having pages: overview, map, station 1..n. Every page change discards the walker's orientation, which is why a single PDF competes with them.
- Sheet-over-map is Google Maps' pattern. Trail sites lack its coupling to a station sequence, the map's selection and GPS; they are built on CMS pages.
- Phones in portrait, outdoors, in sun, one-handed; desktops and landscape at home. Mobile browsers discard tabs after screen-lock, and some (Samsung Internet) lay a fixed page out under their bottom toolbar. Browsers and devices that fail the map, the location or the audio: docs/design/robustness.md.
- Untrained visitors did not discover that a minimised sheet scrolls.
- The map is MapLibre GL.

## How the site meets it

The screen has two axes: along the trail, the selection; in depth, the sheet.

### Along the trail

Item 0 is the trail itself (length, walking time, start, end, getting there); items 1..n are the stations in order. A tap on a marker, the head's previous and next, and the arrow keys all change the selection, and the map shows it (Camera). The selected station is highlighted, previous and next less strongly, and the leg to the next is emphasised. Markers carry the station numbers, which is how people match the signs on the ground to the map. The overview (item 0), where the whole trail is seen, is one tap from every card.

A start apart from station 1 is marked with the waymark, item 0's glyph, in a marker's disc. It is item 0's place: it takes item 0's look when item 0 is selected and the previous station's look on station 1, and a tap opens item 0, whose end gives the way from it. It lies under the stations' markers, since a loop's start is often a few metres from its first or last station, and at the opening zoom the larger waymark would hide both.

### Objects

A station's marker stands where its sign stands, because the map is how visitors find the sign. What the sign is about can lie elsewhere: a roof below the bridge the sign stands on, rocks in the river off a landing. Where the trail gives that object (docs/design/trail-content.md, Objects), the map draws its shape. A second marker would read as a second place to go, leave the visitor guessing which one is the sign, and say nothing of how far the thing reaches.

The selected station's object is filled and outlined in the selection's colour and named, so the number at the sign and the thing read together. The other stations' objects are faint and unnamed, visible for planning without competing with the selection. The name stands inside a shape with room for it, else below it, or above where the station's marker would cover it there. An object too small to see at the map's scale gets a ring, as a point does. A tap on an object selects its station.

A thing that is gone is drawn where it stood without a body (no fill, a dotted outline or line, an empty ring), with what became of it under its name. Drawn like a thing that stands, it would send the visitor looking for it; left out, the visitor at the sign wouldn't know where it stood.

Objects are drawn unlike the way (the route dashed, the leg solid, a line object a broad pale band, a shape closed) and lie under the route, so the way stays legible where it crosses one.

### The way's level

The route is drawn over the whole basemap, so where it passes under a bridge or a building, or through a tunnel, it would read as crossing what lies above, where a visitor would look for a crossing. There it is drawn faint and without its white edge. A basemap that draws roads as symbols, wider or narrower than they are, puts a line walked on a bridge's sidewalk beside the drawn road, where it reads as a path below; on such a basemap the site draws the trail's own drawing of the leg, on the road, and the station's marker with it (docs/design/trail-content.md, route.geojson). On an aerial the line is drawn where it is walked.

### Markers on one spot

One sign can serve two stations (a building and the square in front of it), so their positions are the same. Markers the map can't separate even at its closest zoom stand side by side, in their order, each its own button: stacked, the lower would be neither seen nor tapped. Markers merely near each other part as the map zooms in. The exception is the selection's previous and next, which the selection's larger marker would cover: the head names them ("‹ 6", "7 ›"), so they step out beside it along the line between them until the zoom parts them.

### Arrival points

The ways on and off the trail that the trail names (docs/design/trail-content.md, Arrival points), a railway station, a bus stop, a lift, are marked with their kind's pictogram on a rounded square, smaller than a station's marker and in one neutral colour: a sign's shape among the stations' discs, so it reads as the way there rather than a place of the trail. They lie under the start's waymark and the stations, for the waymark's reason (Along the trail). One that a station's marker would partly cover gives way until the zoom parts them, as half a pictogram beside a number reads as a digit. They show whatever is selected: a visitor at station 9 who wants to leave looks for them there. A tap shows beside the mark what it is, its name as the timetable has it, the trail's line on it and its link; the selection and the sheet stay, and a tap elsewhere on the map closes it.

### Bounds

The map is bounded to the trail's extent with wide margins and a matching minimum zoom, derived from the trail's data, so panning and zooming can't lose the trail. The bounds hold the map's centre, not the whole view: holding the whole view zooms a tall screen in until the bounds fill its height, which cuts a larger trail off on a phone in portrait. The margins are wide enough that half a view past the edge still shows trail. Near their edge, what is brought into view stands off the middle, and above a card raised past half the screen a band along the southern edge stays under the card; that band is margin, away from the trail.

### Off screen

A finger that brushes the map pans it, most often with older visitors, and what they were looking at is gone with no evident way back. The selection and the visitor get a way back: while either is out of view, a button at the edge of the visible map stands for it, with an arrow towards it and the thing in small (the selection's marker, the visitor's dot). A tap brings it into view, the selection as selecting it does (Camera), the visitor as the locate button does (Walking help). The visitor's edge button duplicates the locate button because it is where the eye is when the visitor finds themselves gone, and it shows which way.

An edge button is shaped like the map's other buttons, not like a mark on the map: anything shaped like a mark reads as a place at that spot. A copy of station 4 beside the visitor's dot says "I am next to station 4" when both are under the sheet or far beyond it, and a visitor who never taps it keeps that false picture. For the same reason its arrow stands apart from the visitor's dot, so it isn't read as their facing, and it carries no distance, which would read as the distance to a station.

A thing is out of view when its centre is not on the visible map: past the screen's edge or under the sheet. For the overview that means no station and no stretch of the route in view, and the arrow points to the trail's nearest part. An edge button appears after its thing has been out of view for a moment, so the sheet passing over a station or a fix at the edge doesn't make it blink, and not while the site itself is moving the map to a selection. It goes when its thing is back, and keeps clear of the map's other buttons and of the other edge button.

### Depth

In portrait the sheet lies over the map. It opens at the peek; scrolled up, it grows to full extent, leaving a strip of map, and then its content scrolls; scrolled down from the peek, it shrinks to its lowest position. Any position between is allowed.

The card's head stays in view at every height: the handle, the row for moving along the trail, and the number and title with the language choice, the title last, above the text. The head is the sheet's grip: a drag on it beside its controls moves the sheet, with a mouse too. Its controls and the language choice share the trail's text setting, as controls each styled for its own job compete for attention.

The row holds previous, overview and next ("‹ 3", the trail's brand name or "Übersicht", "5 ›"). The overview stands in the middle on every station card, so it is where it was on the last card. It has the back button's colours, as a glyph alone in a pale colour looks disabled. Previous and next have the colours of their stations' markers, which sets the way on apart. On station 1 the overview takes the previous button's place and is the way back; the last station has no next. On item 0 the row holds the trail's size and "Start bei 1".

The number stands before the title ("4. Baumriesen"). The selection on the map is expected to tie the card to its marker, so the head doesn't repeat the marker's look. The head is where the number stays readable when the visitor's dot covers it on the map (Walking help). Item 0's title has the trail's mark before it, or the waymark in a disc.

The peek is the sheet's default height. A line of text cut by the screen's edge shows that there is more (Situation), so the peek shows the head and the top half of the card's first line. Where the body marks a row for the peek (content/context.ts), such as a sign strip, that row is shown in full, a button in it clear of the browser's bottom bar, and the line after it is cut.

Below the peek is the lowest position: the head and a strip of the card, the rest map. The sheet stays there while the visitor selects other stations and through a reload (State). Sheets also get lowered by accident, so the strip is the top of the first row cut by the screen's edge, with the scroll marker.

The scroll marker, "Weiterlesen ∨", sits at the right end of the cut line, without covering it, while the card's content continues below the screen's edge, at any height and side by side. It is a word and an arrow rather than a button, as scrolling is what it stands for. It hides over the card's end button once that button's label shows, as it would cover the button's arrow. The sheet can rise to full extent on every card, past a short card's end, so it travels the same distance from card to card.

Testers tapped the word expecting a scroll, so a tap scrolls a page: the line at the marker moves up below the head, stopping where the card's end reaches the screen's edge, and a sheet below full extent rises at most to full extent. It is an ordinary scroll with no state of its own.

The sheet bounces briefly when a station is selected while it is at the peek or lower, and when the grip is tapped then, unless the card's content is all on screen.

The sheet starts at the peek on arrival (first visit, link, QR code) and in portrait after the phone is turned (State).

The site moves the sheet itself at one point: "Next: 8 Title →" at a card's end selects the next station and lowers the sheet to the peek, as the visitor is about to walk.

### Distances and times

A distance or time is shown where the visitor sets out on it: at the card's end, "Weiter · 340 m · 5 min" over the next station, and on item 0 the way to station 1 where the walk starts apart from it, read there and carried along like a signpost's time. While the visitor walks, the map shows the leg and their dot on it; a figure shown then would be for the leg after the card they opened, or for the whole of one they are partly through. A station's details give the time to the walk's end, at the last station the way on to the end (docs/design/trail-content.md, The walk's start and end).

### Camera

A visitor who has never used the site should find the map doing what they expected when they select a station. The map moves as little as it can, so the visitor keeps track of where they were, and when it moves it puts the selection where a newcomer looks for it. The view that counts is the part of the map the sheet leaves visible: a station under the sheet is not in view.

A selection already in view moves nothing, unless it was opened on its own (below): a visitor who tapped a marker sees it change where it is. A station with an object (Objects) is in view when its marker and its object's name, whole, are; brought into view, it gets room for the name, so the name doesn't end under the sheet or past the screen's edge. A station out of view is brought near the middle: a newcomer who doesn't yet know what "selected" looks like looks for it there, and a station at one edge of the view, with another marked station at the opposite edge, takes seconds to tell apart. The map zooms out where it must and doesn't zoom in, and may leave the station a little off the middle to spare a zoom-out. The exception is a station whose marker covers its own object at the map's scale: the map zooms in until the object shows beside the marker, as far as what else must stay in view allows, since under the marker the visitor can't see what to look at.

How far out the map goes depends on how the station was reached. Opened on its own (from a link or a QR code, the overview's list or "Start bei 1", or its edge button), it is shown at a scale where streets and buildings read, whether it was in view or not, with its neighbours and the legs to them as far as they fit; a longer leg runs off the screen and its line shows the way. At the whole trail's scale a station's view would look like the overview, the other stations bunched in a corner. Stepped to from the station before or after it (the head's buttons, "Next", Back), the station stepped from and the leg between come into view too, however long the leg: a visitor who selects the next station and walks there needs the way from where they stand. A station's object comes into view with it, however far from the sign it lies. The overview brings the whole trail.

The scale is chosen for the map as the sheet leaves it at its peek, whatever the sheet's height. Above a raised card the station stands in the strip at the peek's scale, rather than the map zooming out to squeeze the rest into the strip; lowering the card shows the rest. At the lowest position the scale is the same, and what the map brings into view is placed above where the peek reaches, so the sheet back at its peek covers none of it.

The map eases from the old view to the new; a zoom-out, pan, zoom-in flight suits spread-out maps, not a trail inside a town. The locate button moves the map the same way (Walking help).

### Listening

Where an item has audio (docs/design/trail-content.md), its card has a player. Audio should be easy to discover for the visitors who need it (docs/backlog.md, Audio); the player stands directly above the text it reads. On most cards the details, a sign strip or the machine-translation note come first, which puts the player below the peek: a visitor who never finds out that the sheet scrolls misses it (Not known). Every reader passes it, so it is kept quiet: a play sign in a disc, the word "Vorlesen" (read aloud) and the length, with only the disc filled. Once started, the position and a slider replace the length in the same row. While it plays, the lock screen and headphones have play, pause and seek; in the card the player is out of sight once the visitor reads on, and at the peek and below. Navigating to another card stops the audio, to avoid hearing one station while looking at another (Not known). A publisher's further recordings of a station are listed after its text (docs/design/trail-content.md, recordings), each a play button with its title and length.

### Controls

The map's buttons stand together at the right: the basemap choice above the locate button. The basemap choice is the layers symbol map apps use; a tap opens the trail's basemaps beside it as small pictures of the trail's first station, the current one ringed, each named. A picture shows what a name can't, how much contrast a map has, which matters when choosing between a Landeskarte and a light map; the panel stays open for comparing until a tap elsewhere. A row of named basemaps at the map's top, beside the attribution, doesn't fit a narrow phone; the symbol costs a tap and hides the choice behind it. When the sheet leaves only a strip of map, the buttons slide down under the card as the strip shrinks and come back as it grows, unchanged in form, so lowering the sheet brings them back. The locate button rides above the sheet's top edge at the right, within the thumb's reach; side by side, it is in the map's lower right corner.

### Landscape and desktop

The same DOM, the map beside the sheet with a draggable divider within limits; chosen by aspect ratio, not device. The card's column starts wide enough for the trail's name on the overview's button, where that leaves the map its minimum. On a phone turned sideways the head would take up to half the screen's height, so there it scrolls away with the card, and the map beside it still has the markers to select by.

### Walking help

Walking help (its version: docs/backlog.md) shows the visitor's position on the map and which way they face. With the route drawn and the visitor a dot on it, keeping the dot on the line takes little map reading, so the map stays north up and doesn't follow the visitor. A map turned with the visitor confuses, most when the compass is off, which the site can't tell (only iOS reports the compass's error). A map that follows the visitor moves by itself, stops following unnoticed when a finger brushes it, and shows a visitor away from the route a map with no trail on it.

- The dot: the blue map apps use for "you", its accuracy as a pale circle, and while a heading is known a pointer on its ring towards where they face. Where the compass measures its error (iOS) a cone of that width shows it; elsewhere there is none, since a cone of a width nobody measured would claim an accuracy. A fix too old to say where the visitor stands (a dead spot, a lift, the page back from the background) is stale: the dot goes grey and the leg walked (below) loses its emphasis until the next fix.
- At a station: the dot lies over the station markers at any distance, since a station is where "you are here" matters most, and a look that changed near a marker would flicker where it changed. On the selected marker, larger than the dot, it sits like a bull's-eye. On an unselected one it covers the number: the visitor standing there has the sign in front of them, the numbers either side give the order, and a tap on the dot goes through to the marker and opens its card, whose head shows the number. Its white ring, not its colour, sets it apart from a marker, as a trail's accent may be close to the visitor's blue.
- The locate button: location is asked for from a tap on it, so the browser's prompt answers the visitor's own request; a prompt that comes unasked tends to be refused by reflex. It has one look, the usual "show me" symbol, as no established symbol means on or off. A tap shows the visitor: out of view, they are brought near the middle as a selection is (Camera), with the trail's nearest point however far it is, so a visitor off the trail sees which way it lies; and the dot pulses, so the eye finds it whether the map moved or not. Above a raised card the trail can lie under the card. Without a fresh fix the tap waits for one, showing a stale one meanwhile, unless the visitor moves the map or changes the card. A visitor outside the bounds (at home, or at a railway station a few kilometres off) can't be brought into view: the map shows the whole trail, their edge button (Off screen) points towards them, and one line says how far from the trail they are.
- Heading: the compass where the device has one and allows it, else the GPS course while walking (between fixes at walking pace, so a jumping fix gives no direction). A compass without an estimate of its error gives way to the course while the visitor walks, as walking tells the direction better than an uncalibrated sensor. The compass on iOS needs a permission asked from a tap; the locate button's tap asks it first, so it still counts as the tap's. Location and the compass need https; a phone on a local preview gets it from the https dev server (docs/design/trail-content.md, Building and checking).
- Permission: the browser asks on the first tap. Location lasts for the tab: once on, it is back after a reload or the tab's return after screen-lock without a tap, where the browser allows it, and the map stays as the visitor left it (State); a new tab or a later visit starts without it. There is no off: a visitor who wants none closes the tab. Refused, or without https, the map says so in one line, with how to allow it.
- The leg walked: while the visitor is on the leg into the selected station and not yet there, the map emphasises that leg instead of the one leading on, so a visitor who opened the next card and walks there sees the path they are on.

### State

The selected station is in the URL (`#7`), so a reload, a shared link or a QR code lands on a station, with the sheet at the peek. Browser navigation (a reload, a tab discarded after screen-lock and restored) should cost the visitor nothing, so the sheet's position, the card's scroll, the view and location survive it in the tab. A sheet at its peek or lowest comes back as that, whatever the window's height by then, as the browser's bars come and go and a measured position would miss either by a few lines. A turn of the phone between portrait and side by side, live or while the tab was away, isn't browser navigation: the new layout starts its sheet as it does (Depth; side by side, the card from its top) and keeps the station and what was in the middle of the visible map, now in the middle of what the new layout leaves visible; the selection then shows as after a selection (Camera). Each station change is a history entry, so Back steps back through the cards; leaving the site on Back would surprise.

### Language

With more than one language, a compact choice in the title row: the current code and a ∨ ("DE ∨"), as government sites show it; a tap opens the device's own picker with the languages in their own names. It is a setting of the whole site and sits in every card's head, where the visitor's eye is. The site opens in the browser's language where the trail has it. Details and the machine-translation note: docs/design/trail-content.md, Languages.

### Basemap

The trail's first basemap is the default (docs/design/trail-content.md, trail.json); which comes first is the trail's choice. A national map such as swisstopo's Landeskarte says "this is our country, not Google", which a local audience appreciates, older visitors especially; a light map such as swisstopo's light basemap gives the route and the markers more contrast and marks bus and train stations. The site doesn't switch the visitor's basemap by itself.

### Attribution

The map's attribution line stays visible over whatever map remains. It credits the basemap and the sources of what the trail draws (docs/design/trail-content.md, Sources).

## Not known

Nothing on this screen has been tried on the ground or on iOS, and much of it has only been seen in headless browsers (docs/backlog.md, State).

Questions that looking at a phone won't settle:

- Whether a trail is signposted on the ground, which decides how much navigation the site carries between stations.
- Whether audio should carry on, or continue with the next station's recording, when the visitor walks on.
- Whether a station link (a QR code at its placard) should land at full extent: the visitor standing there wants the text. For the overview, the map may be the point.
- Whether the language choice belongs with the map's buttons, which would give the title the head's full width; visitors may not look there for a setting of the text, and the choice doesn't change the map's own words.
- Whether the bounds are still needed now that the selection and the visitor have their edge buttons.
- The divider's limits side by side per aspect ratio, almost certainly different for the map's side and the card's.

To see on a real phone, in the hand and in sunlight:

- The sheet under a finger: whether it wants snap points or free positions. A flick down on a raised sheet can run past the peek to the lowest position.
- Whether the small things can be read and hit: the scroll marker at the screen's edge, the player's disc and slider on a small phone, the locate button above a raised sheet.
- The scroll marker where it lies over the right half of a started recording's slider at the screen's edge.
- The visitor's dot: whether the facing pointer is steady with the phone held flat, raised and in landscape (on Android the site turns orientation into a heading; iOS gives one), whether the pulse after a tap on the locate button is seen, and how the dot reads on an unselected marker, where its white ring merges with the marker.
- Audio with the screen locked, which the browsers' media session should carry; not tried on Android or iOS.
- iOS as a whole: the compass permission, and the sheet's lowest position above the home indicator.
- Arrival points: whether the pictograms read at their size and on the aerial; whether the box a tap opens is in the way.
- Objects: whether the fill and outline hold on the aerial and in sun, whether the other stations' faint ones can be seen at all, and whether the name reads as the site's rather than the basemap's.

To see with visitors who have never used the site, on a trail:

- Whether they recognise the layers symbol as the way to another map, older visitors especially, and whether the pictures tell the basemaps apart at their size.
- Whether they find out that the sheet scrolls: whether the cut line, "Weiterlesen" and the bounce are noticed and enough; whether they tap the word, and whether one who only taps gets back down to the map. If that fails, the fallback is a visible button that opens and closes the sheet.
- Whether those who need the card read aloud find the player above the text, below the peek; if they don't, a second play button in the head would reach them. Whether the disc reads as play to older visitors, and whether one who lowered the sheet while a recording plays finds where to pause it.
- Whether one who lowered the sheet by accident reads the strip under the head as a card that goes on, and whether one who keeps it lowered minds that "Next" at a card's end brings it back to its peek.
- Whether the overview's button, carrying the trail's brand name, reads as the way to the whole trail or as a heading.
- Whether the next station's button, its number and chevron in the next marker's colour, reads as the way on.
- Whether visitors who listen and then go on by the head's "5 ›" miss the leg's length and time, which only the card's end gives; if so, a label on the leg on the map would reach them.
- Whether the edge buttons are noticed and tapped after an accidental pan, and whether the selection's, which shows in the strip above a raised sheet whenever the station is under the card, helps a reader or distracts one.
- Whether the camera does what they expect: a station in view but at the view's edge stays where it is; a station opened on its own shows only its surroundings; a step along a long leg goes far out; a visitor far from the trail, shown above a raised card, has to lower the card to see the trail.
- Whether they miss the number of an unselected station their dot covers, and whether those who scan a code at each station, a new tab each time, mind tapping the locate button again.
- Walking: whether the GPS course gives a usable facing in an old town's lanes, and whether a fix goes stale at the right age.
- Arrival points: whether visitors find the railway station or the stop on the map, and whether one near a station, under its marker until the map is zoomed in (the demo's two railway stations, some 20 to 30 m from stations 1 and 8), is found at all.
- Objects: whether a station's shape reads as the thing to look at and its marker as where to stand, at home and on the way; whether a gone thing's dotted outline reads as where something stood; whether, at the sign, the shape beside their dot is enough to find what the sign is about; and whether the other stations' faint objects help in planning or clutter.
