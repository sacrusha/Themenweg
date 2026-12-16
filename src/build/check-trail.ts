// npm run check: loads the trail folder the build would use and prints what
// the engine derived from it, so a trail's author can see problems before
// they show on the map.

import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTrail, resolveTrailDir, TrailError } from "./trail.ts";
import { distance } from "../app/geo.ts";
import { placedIn } from "../app/content/placed.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
try {
  const t = loadTrail(resolveTrailDir(repoRoot));
  const src = t.languages[0];
  console.log(
    `Trail ${t.id} (${t.languages.join(", ")}): ${t.items.length - 1} stations, ${(t.length / 1000).toFixed(2)} km along the route` +
      (t.minutes !== undefined ? `, ${Math.round(t.minutes)} min walking at the ${t.publisherPace ? `publisher's pace (trail.json walkMinutes)${t.signpostMinutes !== undefined ? `, ${Math.round(t.signpostMinutes)} min at the signposts'` : ""}` : "signposts' pace"}` : ", no walking times (route.geojson has no heights: build/route-trail.py heights)"),
  );
  for (const l of t.legs) {
    const name = l.from === 0 ? `from the start, ${t.start!.name[src]}` : t.items[l.from].title[src] + (l.to === t.items.length ? ", to the end" : "");
    const time = l.minutes !== undefined ? `${l.minutes.toFixed(1).padStart(5)} min` : "";
    console.log(`  ${String(l.from).padStart(2)}→${String(l.to).padEnd(2)} ${String(l.length).padStart(5)} m${time}${l.straight ? "  STRAIGHT LINE (no path along the route)" : ""}   ${name}`);
  }
  const lb = t.limits.bounds;
  console.log(`Map bounded to ${lb[0][1].toFixed(4)},${lb[0][0].toFixed(4)} – ${lb[1][1].toFixed(4)},${lb[1][0].toFixed(4)}, minimum zoom ${t.limits.minZoom}`);
  const ends = Object.entries(t.report.endsOffRoute).map(([k, d]) => ` ${k}:${d}`).join("");
  console.log(`Stations' distance to the route (m): ${t.report.offRoute.map((d, i) => `${i + 1}:${d}`).join(" ")}${ends}`);
  const objects = t.items.filter((it) => it.objects.length);
  const thing = (it: (typeof t.items)[number], o: (typeof it.objects)[number]) => `${o.name[src]}${o.secondary ? " (secondary)" : ""} ${Math.round(distance(it.position!, o.at))}`;
  if (objects.length) console.log(`Objects, from the sign (m): ${objects.map((it) => `${it.n} ${it.objects.map((o) => thing(it, o)).join(", ")}`).join("; ")}`);
  const stops = t.items.slice(1);
  const nearest = (p: [number, number]) => stops.reduce((a, it) => (distance(p, it.position!) < distance(p, a.position!) ? it : a));
  if (t.arrivals.length) console.log(`Arrival points, to the nearest station (m): ${t.arrivals.map((a) => { const s = nearest(a.position); return `${a.kind} ${a.name[src]} ${Math.round(distance(a.position, s.position!))} (to ${s.n})`; }).join("; ")}`);
  console.log(`Credited: ${t.credits.length ? t.credits.map((c) => `${c.key} (${c.uses.join(", ")})`).join("; ") : "no source"}`);
  if (t.unsourced.length) console.log(`Naming no source, so credited to none (fine where it is the publisher's own): ${t.unsourced.join("; ")}`);
  if (t.unusedSources.length) console.log(`Declared in trail.json sources, named by no data, so credited nowhere: ${t.unusedSources.join(", ")}`);
  console.log(`Gaps bridged between route fragments: ${t.report.bridges.length ? t.report.bridges.map((b) => `${b.length} m at ${b.at[1].toFixed(5)},${b.at[0].toFixed(5)}`).join("; ") : "none"}`);
  for (const lang of t.languages.slice(1)) {
    const gaps: string[] = [];
    const gap = (what: string, missing: (it: (typeof t.items)[number]) => boolean) => {
      const n = t.items.filter(missing).map((it) => it.n);
      if (n.length) gaps.push(`${what} missing for ${n.join(" ")}`);
    };
    const lacks = (a: Record<string, string> | undefined) => !!a?.[src] && !a[lang];
    gap("titles", (it) => !it.title[lang]);
    gap("texts", (it) => !!it.body[src] && !it.body[lang]);
    gap("fields", (it) => Object.values(it.fields).some(lacks));
    gap("image captions", (it) => it.images.some((im) => lacks(im.caption) || lacks(im.alt)));
    gap("objects' names", (it) => it.objects.some((o) => lacks(o.name) || lacks(o.gone)));
    gap("credits", (it) => lacks(it.credit));
    console.log(
      `Language ${lang}${t.machineTranslated.includes(lang) ? " (machine translation, marked as such in the cards)" : ""}: ` +
        (gaps.length ? gaps.join("; ") + " (the cards fall back to " + src + ")" : "complete"),
    );
    // A translation follows its source's structure; a picture placed otherwise is likely a slip.
    const placedOtherwise = t.items.filter((it) => it.body[lang] && placedIn(it.body[lang]).join() !== placedIn(it.body[src] ?? "").join()).map((it) => it.n);
    if (placedOtherwise.length) console.log(`Language ${lang}: pictures placed otherwise than in ${src}'s text (a slip?): ${placedOtherwise.join(" ")}`);
  }
  for (const lang of t.languages) {
    const have = t.items.filter((it) => it.audio[lang]);
    const stale = have.filter((it) => it.audio[lang].stale).map((it) => it.n);
    const recorded = have.filter((it) => !it.audio[lang].synthetic).map((it) => it.n);
    const readings = have.filter((it) => it.audio[lang].synthetic && it.audio[lang].reading).map((it) => it.n);
    const missing = t.items.filter((it) => !it.audio[lang] && it.body[lang]).map((it) => it.n);
    const mb = have.reduce((sum, it) => sum + statSync(it.audio[lang].file).size, 0) / 1048576;
    console.log(
      `Audio ${lang}: ${have.length} of ${t.items.length} items, ${mb.toFixed(1)} MB` +
        (recorded.length ? `; recordings: ${recorded.join(" ")}` : "") +
        (readings.length ? `; spoken from a reading: ${readings.join(" ")}` : "") +
        (missing.length ? `; none for ${missing.join(" ")}` : "") +
        (stale.length ? `; TEXT CHANGED since the speech was made: ${stale.join(" ")} (run build/make-audio.py)` : ""),
    );
  }
  const recorded = t.items.filter((it) => it.recordings.length);
  if (recorded.length) console.log(`Recordings: ${recorded.map((it) => `${it.n} (${it.recordings.length})`).join(", ")}`);
  // Two lines of the card's head hold about this many characters on a 360 px
  // phone; word breaks make it an estimate.
  const LONG_TITLE = 45;
  for (const lang of t.languages) {
    const long = t.items.filter((it) => (it.title[lang]?.length ?? 0) > LONG_TITLE && !it.shortTitle[lang]).map((it) => it.n);
    if (long.length) console.log(`Titles ${lang} over ${LONG_TITLE} characters without a shortTitle, likely cut off in the card's head on a phone: ${long.join(" ")}`);
  }
  const far = t.report.offRoute.map((d, i) => [d, i + 1]).filter(([d]) => d > 50);
  if (far.length) console.log(`More than 50 m off the route: ${far.map(([d, n]) => `${n} (${d} m)`).join(", ")}`);
  if (t.warnings.length) console.log(`Fields the format doesn't know (a typo?), ignored:\n  ${t.warnings.join("\n  ")}`);
} catch (e) {
  if (e instanceof TrailError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
