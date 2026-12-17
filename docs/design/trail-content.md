# The trail folder

## Purpose

A trail's content and look are kept apart from the engine, in one folder, `trails/<id>/`, so that another trail's site is a fork with its own folder, and engine updates merge into a fork without conflicts. This file describes the folder for whoever fills one: usually an AI working from a trail's material, with the trail's person beside it.

## Situation

- A trail's material varies: often printed (a leaflet with a map and a station list, placards with text and photos), sometimes web pages or a GPX track. Positions and routes traced from print are approximate, and a route often arrives as unordered fragments rather than one line.
- A publisher rarely has translations. One made by machine is useful at once and can be wrong (Languages).
- One build makes one trail's site.
- The demo trail lives the same way in `demo/<id>/` and is built only while `trails/` holds no trail, so a fork's own trail needs no setting, and a pull of the framework puts no second trail beside it.

## Layout

```
trails/<id>/
  trail.json             the trail: item 0 of the sheet, map, theme
  text.<lang>.md         item 0's text (optional)
  audio.<lang>.mp3       item 0's text spoken (optional)
  reading.<lang>.md      what is spoken in place of the text (optional)
  audio.json             what build/make-audio.py made, and from which text
  route.geojson          the route as drawn, with heights for walking times (optional)
  route-trace.geojson    the route as traced from the printed map; input of build/route-trail.py (optional)
  legspec.json           corrections to the routing: via points, hints (optional)
  theme.css              the trail's look beyond its colours (optional)
  <files theme.css uses> fonts, images, by url() (optional)
  <image files>          item 0's photos, cover and logos, named in trail.json
  <audio files>          item 0's recordings, listed in trail.json (optional)
  stations/
    01-<slug>/
      station.json       one station
      text.<lang>.md     its text (optional)
      audio.<lang>.mp3   its text spoken (optional)
      reading.<lang>.md  what is spoken in place of its text (optional)
      <image files>      its photos, listed in station.json
      <audio files>      its recordings, listed in station.json (optional)
    02-<slug>/
    ...
```

**Texts** are objects keyed by language code, `{ "de": "…", "en": "…" }`. The first code in `trail.json` `languages` is the source language and must be present wherever a text is required; other languages may be missing, and the site falls back to the source language.

**Order and numbers.** Station folders sort by name; the n-th folder is station n, and n is the number on the map marker and, where a trail's signs are numbered, on the signs. So folders are named with a two-digit prefix in walking order; the slug after it is only for people. A station's address is its `id` (station.json), its number unless it names another: its page is `<id>/` below the site's address, and `#<id>` on any of the site's pages leads to it as well, the form for printed codes (docs/design/surface.md, State). Printed codes and shared links carry the id, so where codes are out, a station inserted before others leaves them their old numbers as ids.

### trail.json

| Field | | |
|---|---|---|
| `languages` | required | Language codes; the first is the source language. With more than one, the site offers a choice (Languages). |
| `machineTranslated` | list | The languages, other than the source, whose texts are machine translations nobody has reviewed. The cards in those languages say so (Languages). |
| `title` | required, text | The trail's name. Page title and item 0's heading. |
| `shortTitle` | text | The trail's name in fewer words, for item 0's title in the card's head. |
| `subtitle` | text | One line under the title; also the page description. |
| `publisher` | text | Who publishes the trail, shown at the end of item 0. |
| `duration` | text | The time the publisher gives for the visit, in its words, saying what it includes (`"etwa 2 Stunden mit Halt an den Tafeln"`). Shown as it is, beside the walking time (The walk's start and end). |
| `walkMinutes` | number | The publisher's walking time without stops, in minutes (`60` for "rund 1 Stunde reine Spazierzeit"), where it differs from the route's by pace alone. The legs' times are scaled to add up to it (The walk's start and end). |
| `length` | text | The walk's length as the publisher states it (`"3,7 km"`), shown in place of the length derived from the route. The two often differ (a leaflet's 3.7 km routed over OSM as 3.4 km), and the publisher's is what the visitor has seen on the leaflet and the signs. |
| `start` | object | Where the walk begins, named as visitors know the place: `{ "name": text }` for station 1's place, with `"position": [lon, lat]` for a place of its own before station 1 (an overview board, a car park), which the map marks and from which the route runs to station 1 (The walk's start and end). Without one, the walk begins at station 1, unnamed. |
| `end` | object or `"start"` | Where the walk ends: a place as `start` gives one, the last station's without a position, or `"start"`, back where it began. With a position the route runs on from the last station to it. Without one, the walk ends at the last station, unnamed. |
| `gettingThere` | text | How to reach the start, in Markdown: a paragraph for each way of arriving, a link to the timetable. |
| `arrivals` | list | The ways on to the trail and off it, which the map marks: railway stations, bus stops, a lift, a car park (Arrival points). |
| `links` | list | `{ "label": text, "url": "…" }`, shown in item 0. |
| `stationFields` | list | The short facts every station card shows, in order: `{ "key": "…", "label": text }`. The keys are the trail's own (`location`, `subject`). A location that says where exactly the sign stands helps a visitor find it: a station's position on the map can be some metres off, and a sign can be hidden or gone. |
| `images` | list | Photos for item 0, as for stations. |
| `recordings` | list | Recordings for item 0, as for stations. |
| `credit` | text | Item 0's text's credit, as a station's. |
| `theme` | object | `accent` (markers, route) and `accentDark` (selection, buttons, the page's icon where the trail has no `mark`; it carries white text), as `"#rrggbb"`. |
| `mark` | file name | The trail's own mark, a picture in the trail folder (a publisher's emblem, a trail's symbol), shown where the engine otherwise draws its waymark for the trail: before the overview's title, before the trail's name in the top bar, and as the page's icon. It is shown at the height of a line of text, in both colour schemes and with no text of its own, which suits a picture that reads small with nothing around it (a round emblem without the square it was printed on). |
| `brandName` | text | The trail's name as its brand, in the top bar, the same in every language. Without one, the bar shows the trail's title in the visitor's language. |
| `cover` | image | One photo, as in `images`, at the top of item 0; also the picture of a shared link's preview, where the build knows the site's address (`npm run deploy`, the GitHub Pages workflow). |
| `footer` | object | The end of item 0, who stands behind the trail: `logos`, a list of `{ "file": "logo.png", "alt": text, "url": "…" }` (`url` optional), and `text`, a text in Markdown. A logo drawn for paper comes on its own opaque white ground: a browser that darkens pages by its own rules dims that but keeps it, where a transparent logo is lost on the darkened paper (docs/design/robustness.md). |
| `map.basemaps` | list | The basemaps, first is the default; with more than one the map offers a choice. Each is `{ "label": text, "style": "<MapLibre style URL>" }` for vector tiles, or `{ "label": text, "tiles": ["…/{z}/{x}/{y}.jpeg"], "tileSize": 256, "maxzoom": 17, "attribution": "<HTML>" }` for raster tiles, where `"source": "<key>"` can stand for the attribution (Sources). `maxzoom` is the closest zoom whose tiles are drawn at their scale rather than enlarged from coarser ones (swisstopo's Landeskarte 17, though it serves enlargements to 19; its Luftbild 20): an enlarged map's labels and buildings blur on a phone, so the site opens no closer. `"drawing": "<name>"` has the basemap draw the route as route.geojson's drawing of that name, where a leg has one (route.geojson). `"paint": { "raster-saturation": -0.3, "raster-brightness-min": 0.35 }` gives a raster basemap MapLibre's raster paint properties, numbers only: a busy map, lighter and less saturated, leaves the route and the markers standing out (docs/design/surface.md, Basemap). Without any basemap, the engine uses an OSM-based vector map. |
| `sources` | object | Sources of the trail's data beyond the engine's own, by key: `{ "<key>": { "credit": text, "url": "…" } }` (Sources). |
| `map.margin` | number | Metres the map may show beyond the trail's extent (stations, their objects and route). Default: the larger of 1.5 km and half the extent. |

### Languages

Purpose: a visitor who doesn't read the trail's language can use it, at the station and at home, and is told how far to trust what they read.

**What a language is.** A code in `languages`, and for each text the language's entry: `title`, `fields`, captions and alts, credits, item 0's fields and `text.<lang>.md`, and optionally `audio.<lang>.mp3`. Nothing needs all of it: what a language lacks, the card shows in the source language, which is also how a proper name or the trail's own words are left untranslated. The site's own words (buttons, hints) are `app/strings.ts`, in German, English and French; a language the engine has no strings for gets English. `npm run check` lists per language what is missing.

**Which language opens.** A link or a sign's QR code can name one (`?lang=en`); otherwise the visitor's earlier choice, then the browser's languages decide (`app/language.ts`).

**Machine translations.** A language listed in `machineTranslated` opens every card with a note, "Machine translation (original: German), not checked by the publisher. It may contain errors.", and a button to the original. A translation doesn't have to be literal and should be able to stand on its own.

### theme.css

The trail's look beyond its two colours. The engine loads it after all its own stylesheets and MapLibre's, and `url()`s in it resolve next to it. It sets the engine's tokens on `:root` (src/app/style.css lists them and says what each is for) and may restyle the card's classes.

- What sits on the map is painted on canvas from the tokens on `:root` (docs/design/dark.md), so its look is set through them, not through its classes.
- The site follows the device into dark. A colour the theme sets needs its dark value too, in `@media (prefers-color-scheme: dark)` after it, except the map's tokens (`--marker`, `--prev`, `--next`, their text colours, `--arrival`, `--on-arrival`, `--you` and its kin), which are the same in both.
- A publisher's look is often a ground more than an accent: the title on the brand's colour, a pale panel under the facts. A part of the card takes a ground of its own where the theme sets the tokens anew on that part's class; the head (`.card-head`) and the top bar (`.top-bar`) are such parts, and which token paints what in them is in src/app/style.css. A token set on a part doesn't reach the map, which reads `:root`: the head's buttons share `--prev` and `--next` with the map's markers, so those are set on `:root`.
- The card body's classes are the content framework's (docs/design/layers.md), with their styles still in src/app/style.css, so an engine change can move them. Photos carry `data-shape` (`square`, `portrait`, `landscape`) and their width over their height as `--ar`; those the text places stand in a `.photo-run`, and of the others the first is `.photo-lead`, the rest inside `.photo-insets`.
- Colours that work at sign size can fail on a phone outdoors: a light print green carries white text at little more than 2:1. `accentDark` is the colour that carries white text.
- A printed typeface is often licensed and can't be bundled; a free face with its metrics can stand in where the device lacks it, within that face's licence.
- Station markers in a grey close to the arrival points' can be confused with them, as seen on one trail.

A face sets where its letters sit in every box that centres them: the head's buttons, the language choice, the stations' numbers, the player. The box centres the face's line, from its ascent to its descent, not its capitals. Where the ascent less the descent is the capital height, as in the engine's Public Sans, the capitals sit in the middle; a face with another balance sits off by half the difference in all those boxes at once. Where its `hhea`, typo and win metrics differ and it doesn't set USE_TYPO_METRICS, systems differ in which they take. A correction box by box leaves the next box off; the face's metrics, set where the face is made or subset, reach them all.

### station.json

| Field | | |
|---|---|---|
| `id` | | The station's part of its address and of printed codes (Order and numbers): lower-case letters, digits and hyphens, `"7"` or `"muehle"`. Its number where it has none. |
| `title` | required, text | The station's heading (the sign's title). |
| `shortTitle` | text | The title in fewer words, for the card's head and the lock screen while it plays. `npm run check` lists titles over about 45 characters that have none. |
| `position` | required | `[longitude, latitude]`, WGS84 degrees, GeoJSON order: where the sign stands, as surveyed, else as the trail's own map shows it (Objects). Stations that share a sign share its position. |
| `objects` | list | What the station is about, where that isn't the spot the sign stands on: `[{ "name": text, "geometry": … }, …]`, one for each thing (Objects). |
| `fields` | object | Values for the trail's `stationFields`, by key; each a text. Keys not declared there are an error. |
| `images` | list | `{ "file": "kestrel.jpg", "caption": text, "alt": text, "credit": "…", "license": "…", "page": "https://…" }`. `file` is next to `station.json` (JPEG, PNG, WebP, GIF or SVG). `caption` takes inline Markdown, so a species' name can be in italics as the sign prints it (`"Kestrel (*Falco tinnunculus*)"`); `alt` is plain text and defaults to the caption's words. `credit` and `license` are shown with the photos; a Creative Commons licence named as its deed names it ("CC BY-SA 4.0", "CC BY 3.0 de", "CC0") links to its text, and `page`, where the picture is published (its Commons page), is what the credit links to. The card shows the photos where the text places them (text.&lt;lang&gt;.md), the others after the text. |
| `recordings` | list | The publisher's recordings for the station beyond its spoken text (recordings). |
| `credit` | text | What the station's text owes and to whom, as the trail words it, in inline Markdown: its author, what it was written from, their licence (`"Text: Hanna Muster"`, `"Nach dem Inventarblatt [Bahnhof](https://…) der kantonalen Denkmalpflege (Kanton Zürich, Baudirektion, kantonale Denkmalpflege, CC BY 4.0)"`). The card shows it in small print at its end, after the photos' credits; the speech leaves it out (Sources). |

#### Objects

Purpose: a visitor can tell what a station is about in the world, and where it is, when that isn't where the sign stands: planning at home, walking there, standing at the sign.

A station's `position` is its sign, and what the sign is about can lie elsewhere (docs/design/surface.md, Objects): a building across a square, or some hundreds of metres off. Where a station has such things, `objects` lists them, each with its name and its shape, which the map draws. An object is a real, defined thing; a station about a theme with nothing in particular to look at has none.

Each thing the visitor tells apart from the others is an object of its own, so that the map names it where it is: a church and its parsonage are two. A thing in parts that is one thing to the visitor, an estate's houses or two rocks, is one object with a `Multi` geometry.

- `name`, required, text: what the thing is, in a few words. The map shows it with the shape; the card says the rest.
- `nameSide`: the side of the thing its name stands on, as the map shows it, north up: `"above"`, `"below"`, `"left"`, `"right"`, or a corner, `"above-left"`, `"above-right"`, `"below-left"`, `"below-right"`. Without one, the name stands inside a shape that has room for it at the map's scale, else below. The map searches for no free place, so the name's place is judged by looking at it, with its station selected, at the scale the station opens at and zoomed in from there: it is there to read in full, and not to lie on a neighbour's object or another of its station's, where it would be taken for that one's name. Further out, a marker over part of the name does no harm.
- `geometry`: a GeoJSON geometry in WGS84: a `Polygon` for a thing with an extent (a roof, a pond, a meadow), a `LineString` for a thing along a line (a hedge, a wall, a stretch of a stream), a `Point` for a thing at a spot (a tree, a statue), or their `Multi` forms for a thing in parts (two rocks). The geometry alone, not a Feature; a polygon's rings end on their first point.
- `gone`, text: where the thing is gone and the sign is all that remains of it, what became of it, as the trail says it ("demolished in 1984, flats since"). The map then draws where it stood as gone, with this under its name. Its geometry is where it stood: a shape from an older edition of the national map or a plan, or a point where only the spot is known.
- `secondary`: `true` for a thing the station tells of beside what it is about, such as the shed across the road from the villa the station is about. The map draws it only while its station is selected, and lighter; the camera brings it into view as it does the neighbouring stations, not at any cost (docs/design/surface.md, Objects). On a sign already printed, what the station tells of is given; where the stations are still being written, a thing worth a mention may rather go unmarked, and one worth a section may be a station of its own.
- `source`: where the geometry comes from, where that isn't the publisher's own (Sources): `"osm"` for a shape taken from OpenStreetMap.

OpenStreetMap maps many such things as shapes (buildings, ponds, islets). A shape can also be traced on the aerial. `npm run check` prints each object's distance from its sign, where swapped coordinates or the wrong building show as an unlikely figure.

### text.&lt;lang&gt;.md

The long text of an item (a placard's text, the trail's introduction), one file per language, in Markdown. Raw HTML passes through into the card, so a `<details>` can keep an answer closed until the visitor taps it, or a table can set out figures.

A long text that speaks of its pictures can place them where it does. With all pictures after the text, a long text buried them: a reader met each long after the passage that tells what it shows. A paragraph of nothing but the item's pictures, by file name with the brackets empty (`![](bild-04.jpg)`), stands where they go; their caption, alt and credit stay in `images`, and the photos the text doesn't place follow it. Placed before the text's first line, a picture heads the text. Several pictures placed together stand in one row that scrolls sideways: set as a group down the page, three or more read as the end of the text, and the text after them came as a surprise. The build stops at a picture that isn't in `images`, is placed twice, has words in its brackets, or stands inside a paragraph, list or heading; `npm run check` names a translation that places pictures otherwise than the source language's text. A picture placed or moved changes the text file, so the check reports the speech made from it as changed, though the words are the same; `make-audio.py` then only records the new text.

### audio.&lt;lang&gt;.mp3

Purpose: a visitor can listen to an item instead of reading it, walking with the phone in a pocket.

The slot is `audio.<lang>.mp3` next to the `text.<lang>.md` it speaks, one per language, MP3 because every browser plays it. A file in the slot is all the site needs: the card then has a player (docs/design/surface.md, Listening), and the lock screen shows the item's number and title. The card plays the file of the language whose text it shows; where that language has the text but no file, there is no player, so speech and screen don't differ.

Two kinds of file fill the slot: a real recording, put there by hand, and speech made by `build/make-audio.py`. The script lists the files it made in `audio.json` and doesn't overwrite one it did not make.

**Making the speech.** The script speaks, per `text.<lang>.md`, the item's title ("Station <number>. Title." for a station, so the listener can match the sign) and the text, through one of two services, chosen per language by the voice. Its header says how it is run and what it keeps; it needs the network and Python 3.10 or newer.

- Microsoft's neural voices via `edge-tts` (`pip install edge-tts`), the default: an unofficial endpoint without a key, fit for a demonstration, for drafts and for translations; the official Azure service has the same voices for production.
- ElevenLabs, where `audio.voices` names one of its voices: hard to tell from a person, and right where the German voices above fail (a year or a number at a sentence's end, rare compounds, foreign names), but it charges for every character it speaks and wants an account's key (secrets/README.md). `--dry-run` counts the characters a run would pay for. Its free plan's output is for non-commercial use only.

What serves a listener depends on the trail, sometimes on the station and the language: a caption can carry the content (a station told mostly in the captions of four maps) or only describe a picture the listener isn't looking at; a table, a list of facts, a hint at the recordings below may want other words when heard. So what the script derives from the card is a draft, and a reading is the judgement on it:

- **The draft.** The text with its Markdown removed. A closed `<details>` is spoken as its `<summary>` only, so the hidden answer is not given away; a table is read cell by cell, a row to a sentence; a picture the text places is passed over; the photos' captions follow the text where `audio.captions` asks for them. `--dry-run` prints what would be spoken.
- **A reading.** `reading.<lang>.md` beside the item's text, where there is one, is spoken in its place, captions and all. It is the words a person or an AI chose for listening to that item in that language. It doesn't follow later changes to the text: `npm run check` names the items spoken from a reading.

A multilingual German voice of Microsoft's (such as Seraphina) picks its language itself, sentence by sentence, and can read a short sentence without German words in it in English (a two-word title, a three-word sentence opening a paragraph). The endpoint accepts no SSML language element, so the language can only be steered through the text, which the script does for German (`spoken()`, `synth()`). The cases were found by running a speech recognizer's language detection over the generated audio, not by ear. Where a German voice still gets a short sentence wrong, a change of wording in `audio.say` or a voice that is not multilingual is the remaining lever.

The speech service is slow (about an hour for thirty stations in three languages), and a walk gets reordered, which gives most stations a new number. So a file is spoken in two parts, the intro (number and title) and the rest, and only the part whose words changed is spoken again.

With ElevenLabs the rest is a part per section of the text, so that a changed sentence costs its section and the pause before a section's title can be set: a listener doesn't see the title, and the voice's own pause was often too short to set it off. What it gets wrong is of two kinds. Some is a matter of spelling and comes back every time: a Swiss name's y read as ü («Nydegger»), a short vowel read long. `audio.say` answers it with a spelling a German reader would say right («Nidegger»; a doubled consonant for a short, open vowel); phonetic script in the text was ignored in German. The rest is chance, a swallowed first sound or a single word in English (two of one trail's sixteen files), and `--again` with some of the section's words speaks that section once more. Context counts: a word said right in a short sample came out wrong in its station's text, so a spelling is tried in the sentences it is for. A speech recognizer run over the files shows whether words are missing; on how a word is said it is no judge: of one trail, the nine spots that two of its models stumbled at were all right to the ear.

Settings are the optional `audio` object in `trail.json`, read by the script only:

| Field | | |
|---|---|---|
| `audio.voices` | object | Voice per language code, an edge-tts voice's name or `elevenlabs:` and a voice's id (`"de": "elevenlabs:onwK4e9ZLuTAKqWW03F9"`). Defaults: `de` de-CH-LeniNeural (Swiss Standard German), `en` en-GB-SoniaNeural, `fr` fr-CH-ArianeNeural, `it` it-IT-ElsaNeural. `edge-tts --list-voices` lists them. In one listening test for German, de-DE Seraphina at +8 % was judged better than the two Swiss Standard German voices, and 0 % too slow. |
| `audio.rate` | text or object | Speaking speed in edge-tts syntax, one value or one per language code. Default `-5%`. ElevenLabs voices have their own pace. |
| `audio.captions` | true | The draft speaks the photos' captions after the text, for the items without a reading. |
| `audio.say` | object | Pronunciation: written text → text to speak, where the voice gets a word wrong (`"km"` → `"Kilometer"`). A value may itself be an object by language code, where the words differ (`"St.": { "de": "Sankt", "en": "Saint" }`). |

### recordings

Purpose: where a publisher has recordings of real voices for a station, several of them and about more than its text (a listening post on the ground, an interview, a bird's call), the visitor hears them from the card. The `audio.<lang>.mp3` slot holds the text spoken, one file to a language; these are the rest. `recordings` in `station.json` (in `trail.json` for item 0) lists them in order:

```
"recordings": [
  { "title": { "de": "Der Biber als Schlüsselart", "en": "The beaver as a keystone species" }, "file": "biber.mp3" },
  { "title": { "de": "…" }, "url": "https://publisher.example/audio/eisvogel.mp3", "lang": "gsw" }
]
```

`title` is required, a text. `file` is an audio file next to `station.json`, built into the site like a photo; or `url`, an https address the recording is played from where it is, the publisher's own server (the site then depends on it, and the publisher's terms decide whether that is allowed). `lang` is the language spoken, the trail's source language where it is missing; a recording has one language and is offered in every language of the card, which says where the language spoken isn't its own.

### The walk's start and end

Purpose: a visitor understands from where to where the walk goes, so that they can read its time and plan the way back: whether they come back to where they set out, or end somewhere else and need a bus or the walk back.

What that takes differs by trail. A loop from a car park that isn't obvious gains from saying so; a walk from one place to another gains from both places named as visitors know them, a tower, a park, which the stations' titles often aren't; a loop whose first and last stations stand by the car park needs nothing said. `start` and `end` in `trail.json` name the places, `end` as `"start"` where the walk comes back to where it began, and item 0 says it in one line.

Where the walk begins or ends at a place of its own, before station 1 or after the last (an overview board by a car park), the endpoint has a position as well, and the route includes the way from the start to station 1 and from the last station to the end. The map marks such a start. The mark earned little where the start lay by a station, and on one trail it covered a railway station's mark.

"Back to the start" invites a misreading, at least in German: as the way just come. On a walk that returns to its start, the stations' cards therefore give the time left to the walk's end without that wording.

A publisher's walking time beside the route's, at its own pace or rounding ("ca. 1 h" against the route's 1 h 05 min), reads as a contradiction. Where the two differ by pace alone, `walkMinutes` gives the publisher's, and every leg's time is scaled by the same factor, so item 0 says what the leaflet says and the stations count down from it. A publisher's time that means something else, such as the visit with stops at the boards, is `duration`, shown beside the walking time.

### Arrival points

Purpose: a visitor finds on the map how to get to the trail and away from it: the railway station, the bus stops, a lift, a car park, so that one coming by train or bus, or leaving mid-trail, sees where that is in relation to the stations.

`gettingThere` says it in words, and the walk's start is one place on the map. A trail often has more: a station at each end, a stop by the third station where the bus runs, a lift from the river up to the railway station halfway along. `arrivals` in `trail.json` lists them, each one mark on the map:

```
"arrivals": [
  { "kind": "train", "name": { "de": "Baden" }, "position": [8.307776, 47.476408], "source": "osm" },
  { "kind": "lift", "name": { "de": "Lift zum Bahnhof" }, "position": [8.30942, 47.475695],
    "note": { "de": "Von der Limmat hinauf zum Bahnhof." },
    "link": { "label": { "de": "Betriebszeiten" }, "url": "https://…" }, "source": "osm" }
]
```

- `kind`, required: `train` (a railway station), `bus` (a bus stop), `lift`, `parking`. It picks the mark's pictogram and the word for it; a kind more is a pictogram more in `app/on-map.ts` and a word in `app/strings.ts`.
- `name`, required, text: as the timetable names the stop, so it can be found there ("Baden", "Mellingen, Lindenplatz").
- `position`, required: `[longitude, latitude]`, where the visitor gets on or off: the station or the stop's platform, the lift's door.
- `note`, text: a line more, in the trail's words: which lines stop, where the lift leads.
- `link`: `{ "label": text, "url": "…" }`, where the visitor finds more: a timetable, the lift's hours.
- `source`: where the position comes from (Sources): `"osm"` for a stop taken from OpenStreetMap.

OpenStreetMap maps stations, stops, lifts and car parks; `build/route-trail.py arrivals [radius]` lists those within the radius (400 m) of a station, with positions to copy. Which of them matter to a visitor is for whoever knows the trail to pick. `npm run check` prints each arrival point's distance to the nearest station, where swapped coordinates show as an unlikely figure.

### route.geojson

A GeoJSON FeatureCollection of LineStrings or MultiLineStrings: one line per leg, as `build/route-trail.py` writes it, or one ordered line, or any number of unordered fragments. Where every feature is a LineString naming its leg's stops in its properties (`from`, `to`; the walk's start is 0 and its end n + 1, where the trail has them), the legs are those lines, and a leg with no line is a straight one. From any other route the build derives the legs (`build/legs.ts`): it joins the fragments into a network, attaches each station at its nearest point and takes the shortest path, which goes wrong where a stretch is walked twice (docs/backlog.md, Open). Where it finds no path the leg is a straight line, and the check says so. A stretch the route passes twice is drawn once: drawn twice, the dashes of one pass fill the gaps of the other. A feature's properties also name where its line and its heights come from (`source`, `heightSource`: Sources).

A map that draws roads as symbols draws them wider or narrower than they are (docs/design/surface.md, The way's level): on one main road's bridge, the Landeskarte draws the road some 12 m wide and swisstopo's light basemap 6 to 8 m, where bridge and sidewalks measure nearer 20 m. A leg's line can therefore have drawings beside it: a LineString naming the leg (`from`, `to`) with `"drawing": "<name>"`, drawn by hand where the map draws the way, which a basemap with that `drawing` (trail.json, `map.basemaps`) shows in place of the walked line. Where a drawing's legs end elsewhere than the walked ones, the stop's marker moves with them on that basemap, so every leg at such a stop needs a line in the drawing; the check refuses a drawing whose lines don't meet. The legs' lengths, times and heights are the walked line's. A basemap without `drawing` shows the walked line, which suits an aerial and a map that draws sidewalks where they are.

Where a line passes beneath something, its `under` property names those stretches, `[[from, to], …]` in metres along it, and the map draws them faint. `build/route-trail.py route` writes them from OSM (a way in a tunnel or a covered one, a crossing beneath a road's or railway's bridge); where OSM doesn't say so, `legspec.json`'s `under` adds the stretch.

Where every point carries a height (a third coordinate, metres), each leg gets a walking time and the trail a total. The times are at one fixed pace: a visitor who knows their pace against it scales it themselves, with no estimate of the site's to overcorrect, and one who joins mid-trail or walks the other way derives their time from the total and the time left. The pace is the Swiss yellow signposts' (`build/walk-time.ts`), because walkers here already know their ratio to those times; a trail's `walkMinutes` sets the publisher's pace in its place. `build/route-trail.py heights` adds the heights from swisstopo's terrain model (swissALTI3D, through its profile service) and runs after every `route`. The service covers Switzerland and some way beyond (Munich answers, Paris doesn't); without heights the site shows no walking times. A fork elsewhere can bring heights from another source as the third coordinate.

#### Routing the legs over real paths

A printed map's route is intent: hand-drawn and schematic, and a traced copy of it follows the drawing, not the paths people walk (one ran along a road for cars where pedestrians take a footpath under a bridge). `build/route-trail.py` routes each leg from one stop to the next over OpenStreetMap's paths and draws the result over the map and the aerial, for someone who knows the ground to check. Its header lists the commands, the inputs and `legspec.json`'s format.

- OSM guides the line but often can't be it: a way it lacks or draws in the wrong place, open ground it leads around, a walk the publisher's map draws elsewhere. Such a leg's line is drawn by hand in `route.geojson`, and `keep A-B` has `route` leave it as it is and say when the router's own line for that leg has changed since.
- A traced route (`route-trace.geojson`) only decides between paths that exist.
- Where OSM draws a street's sidewalks as ways of their own, they meet only at its crossings and junctions. In Switzerland a living street, or a street at 30 km/h or less, has no crosswalks and is crossed anywhere, so the router joins such a street's sidewalks directly (`crossed_anywhere` in the script).
- OSM maps a square or a pedestrian zone by its outline, and people cross it where they like; the router crosses such an area straight.
- `legspec.json` is the record of what a person who knows the ground said: points a leg passes, places it keeps out of, where a station meets the path, stretches beneath something. Every leg not kept is routed again from it.
- A leg's drawings for other basemaps (above) are drawn by hand, and `route` keeps them.

## Sources

Purpose: every source whose data or work the site shows is credited as its terms can be expected to require, and the credit follows the data: when a source's data comes into a trail or leaves it, its credit comes or goes with it, without anyone keeping a list by hand.

A trail's site shows others' work: the basemaps; the route, routed over OpenStreetMap's paths; heights from swisstopo's terrain model; stations' objects drawn from OSM's shapes, an old map or a plan; pictures; texts written from others' work. Their terms ask for a credit: OSM's licence (ODbL) "© OpenStreetMap", linked to its copyright page, where the map shows its data (the OSMF's attribution guidelines accept it beside "© OpenStreetMap contributors"), swisstopo's free geodata the source named, Creative Commons the author and the licence. Such data comes into a trail in a few places, most of it written by a tool, and leaves it by being replaced; a credit kept by hand in the footer outlives the data it was for, and misses data that came later.

So data names its source where it sits, by a key, and the site credits the sources named:

| Where | Field | What of the site |
|---|---|---|
| `route.geojson`, a feature's `properties` | `source` | The route. `build/route-trail.py route` writes `"osm"`. |
| `route.geojson`, a feature's `properties` | `heightSource` | The heights, and so the walking times. `build/route-trail.py heights` writes `"swisstopo"`. |
| `station.json` | `objects[].source` | A station's object. |
| `trail.json` | `arrivals[].source` | An arrival point's position. |
| `trail.json` | `map.basemaps[].source` | A basemap. Its source's credit is its attribution where it gives none. |

The engine knows `osm` and `swisstopo` (`build/sources.ts`). Any other source, a museum's map, the trail declares in `trail.json` `sources`: `{ "<key>": { "credit": text, "url": "…" } }`, the credit as the source asks for it (a text per language, or one string for all) and where it links; a declared key that is the engine's rewords it. A key that is neither is an error. What names no source is credited to none, which fits the publisher's own (a route traced from its map, a shape from its plan).

Some sources may be used only as information. A portal's terms concern what it republishes; the right to reuse data comes from the data's source. geoportal.ch gives what it shows "ausschliesslich zu Informationszwecken" and its terms ask for no automated access: a shape drawn with it as reference is the trail's own and names no source, while copying its shapes is not allowed. The cantons' cadastral surveys (amtliche Vermessung), served through geodienste.ch, follow each canton's terms, which can allow reuse with the source named: Aargau's ask for "Daten des Kantons Aargau" and limit the requests a minute.

The map's attribution line credits the basemap on show and the sources of what the trail draws on it; the end of the overview names every source of the trail's data and what of the site each gave. Pictures are credited one by one, in their own fields (station.json, `images`): Creative Commons asks for the licence's address or text, and a link to the work where that is reasonably practicable, which a licence the engine knows and a picture's `page` give. A credit written into the footer for data that names its source is a second one, which stays when the data goes.

Texts are credited as pictures are, where they sit: an item's `credit` (station.json; trail.json for item 0) is a line in the trail's words after the photos' credits. Most trails' texts are the publisher's own and owe nobody; where a credit stands, it is often the author line a board prints under its text. A text written from others' work credits it as their terms ask: the canton of Zürich's inventory sheets of protected buildings (CC BY 4.0) ask for "Kanton Zürich, Baudirektion, kantonale Denkmalpflege", in those words, and a link to each sheet used; a text adapted from a Wikipedia article names the article and CC BY-SA, and is under CC BY-SA itself. A source that asks for nothing, a lexicon's article, a town's yearbook, can be named there too, where the visitor who wants more of a station looks for it. A credit written into the text is read out at the end of every station; the speech leaves the field out. What all of a trail's texts rest on, or who wrote them all, can be said once, in item 0's credit or the footer.

`npm run check` prints which sources are credited and for what, what could name a source and names none, and declared sources no data names.

## Building and checking

In `src/`: `npm run check` loads the folder as the build would, reports errors by file and field, and prints each leg's length, each station's distance to the route, the gaps it bridged, and the map's bounds, so a wrong join shows before it shows on the map. It also lists the fields the format doesn't know, most likely typos; they are ignored, and the build warns about them too. `npm run dev` serves the site and reloads when a file in the folder changes; `npm run build` writes it to `src/dist/`.

On a phone in the same network, location and the compass need a secure page, which `http://<computer>:5173` is not. `npm run dev:https` serves the same site over https on port 5443, beside `npm run dev`, with a self-signed certificate: the phone warns once that the connection is not private (go on via Advanced, or Show Details on iOS), and the certificate is kept between starts (`src/node_modules/.vite-https/`), so it stays accepted until node_modules is renewed or a year has passed. Vite prints the address to open (`Network: https://…:5443/`).

The build uses the only folder under `trails/` that has a `trail.json`, and the demo's in `demo/` while there is none; with several, the environment variable `THEMENWEG_TRAIL` names one (a folder name under `trails/` or `demo/`, or a path, relative to the repository). The GitHub Pages workflow reads it from the repository variable of the same name, `npm run deploy` from `secrets/cloudflare.env`, or from the file of the target it is given (secrets/README.md).

## Not known

- Whether a row of placed pictures (text.&lt;lang&gt;.md) scrolls sideways under a finger in Safari and Firefox, inside a card that allows only vertical panning (`touch-action: pan-y`): by the spec a scroll container counts on its own, and headless Edge delivered no touches to test it.
- Whether the note above every machine-translated card is more than a visitor needs after seeing it once, and whether marking per language is fine enough once people review only some of a language's texts.
- A translation has no record of the source text it was made from, so nothing says when a changed source has left it behind; the speech has such a record.
- How the voices sound when a voice of another language reads the source language's names.
- How close the walking times come to the signposts the visitor passes: the constants are those swisstopo's map viewer uses (the Schweizmobil variant of the Wanderwege formula), the official ones are not published; and the terrain model at 2 m can make a wall or an embankment beside the path into a climb. Beyond the border the conversion to Swiss coordinates (swisstopo's approximate formulas) grows less exact, and so may the heights.
