#!/usr/bin/env python3
"""Route a trail's legs over real paths, place its stations, and show the result
(docs/design/trail-content.md, route.geojson).

A printed map's route is intent, not geometry. This routes each leg from one
station to the next over the paths OpenStreetMap knows (footways, steps, streets
with no foot ban, across a slow street from sidewalk to sidewalk, and straight
across a square OSM maps as a pedestrian area), writes
route.geojson as one line per leg, and renders every leg over a map or an aerial
so a person who knows the ground can check it. The
pictures use the trail's raster basemaps (trail.json map.basemaps, those with
"tiles"): the first as the map, the next as the aerial; a trail without one is
drawn on OpenStreetMap's map, and has no aerial.

    pip install pillow            # only for render and view
    python src/build/route-trail.py fetch
    python src/build/route-trail.py route [--dry]
    python src/build/route-trail.py heights            (route.geojson's heights, for walking times; `route` runs it)
    python src/build/route-trail.py verify
    python src/build/route-trail.py render [A-B ...] [--aerial] [--osm] [--intended] [--overview] [--out DIR]
                                                       (each leg as that basemap draws it: drawings, stretches beneath)
    python src/build/route-trail.py view N [radius_m]  (a station over the map | the aerial)
    python src/build/route-trail.py explain A-B        (the OSM ways and areas a leg runs on)
    python src/build/route-trail.py keep A-B ...       (these legs' lines in route.geojson are drawn by hand: `route` keeps them)
    python src/build/route-trail.py place N lon lat    (move a station's position)
    python src/build/route-trail.py legs               (the build's legs, as `npm run check` prints them)
    python src/build/route-trail.py arrivals [radius_m] (OSM's stations, stops, lifts and car parks near the stations)

Every command takes --trail FOLDER; without it THEMENWEG_TRAIL, as the build
reads it, or the only folder under trails/, else the demo's. Needs Python 3.10+ and Node 22.18+ (the legs come from the build's
own build/legs.ts, so the numbers equal `npm run check`) and network for the
first fetch and the map tiles. Downloads are cached in .cache/route/ (git-ignored).

Inputs in the trail folder, all optional except the stations:
  legspec.json         corrections, see below
  route-trace.geojson  the route as traced from a printed map. It only decides
                       between paths that exist: an edge's cost is its length
                       times a class factor times 1 + 1.5 * min(1, d / 40 m),
                       d being its distance from the trace.

Legs and stops are numbered as the build numbers them: trail.json's start is 0 and
its end n + 1, where the trail has them, so "0-1" is the way to station 1.

legspec.json:
  {"attach": {"12": [lon, lat]},            where a stop meets the path, when its
                                            nearest path is not the one to walk
   "5-6": {"via": [[lon, lat], ...],        the leg passes these (snapped to the nearest path node)
           "avoid": [[lon, lat, metres]],   the leg keeps out of these circles
           "under": [[[lon, lat], [lon, lat]]], the leg passes beneath something between these two points
                                            (taken where the line passes nearest), where OSM doesn't say so
           "keep": "3f2a…",                 the leg's line in route.geojson is drawn by hand, and
                                            `route` keeps it; the router's line when it was kept
                                            (`keep` writes it), so `route` says when that changes
           "note": "why"}}

route.geojson gets one line per leg, naming its stops ("from", "to"), which the
build takes as they are: legs derived from a merged line attach a station on a
stretch walked twice to whichever pass is nearest, and the bridging of fragment
ends makes shortcuts through blocks. A stretch walked twice is in two legs.
`verify` compares the build's legs with what was routed.

A leg can have lines drawn by hand beside its walked one, for the basemaps that
draw the roads elsewhere than the ground has them ("drawing": the name a
basemap's "drawing" in trail.json gives): `route` keeps them as they are, and
says when the walked line they stand in for moves. Every line gets "under":
the stretches, in metres along it, where it passes beneath a bridge or through
a tunnel or covered way, which the map draws as beneath.
"""

from __future__ import annotations

import argparse
import hashlib
import heapq
import io
import itertools
import json
import math
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "route"
UA = {"User-Agent": "themenweg-route-trail (github.com/sacrusha/Themenweg)"}
# The pictures' map where the trail has no raster basemap (as trail.json would name it).
OSM_MAP = {"tiles": ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], "tileSize": 256, "maxzoom": 19}
OVERPASS = ["https://overpass-api.de", "https://overpass.kumi.systems", "https://overpass.private.coffee"]
MARGIN_M = 300
TRACE_W, TRACE_D = 1.5, 40.0
WALKABLE = {"footway": 1.0, "path": 1.0, "steps": 1.1, "pedestrian": 1.0, "track": 1.1, "living_street": 1.2,
            "residential": 1.3, "service": 1.5, "unclassified": 1.6, "tertiary": 1.8, "secondary": 3.0,
            "primary": 4.0, "cycleway": 1.4, "bridleway": 1.2, "corridor": 1.5, "tertiary_link": 1.8, "secondary_link": 3.0}
ATTACH_TO = ("footway", "path", "steps", "pedestrian", "track", "living_street", "residential", "service",
             "unclassified", "tertiary", "cycleway")
PATHS = ("footway", "path", "steps", "pedestrian", "track", "cycleway", "bridleway", "corridor")
CROSS_M = 20  # the longest way straight across a street between its sidewalks
AREAS = ("pedestrian", "footway", "path")  # mapped as areas, people cross them where they like: a square, a zone
AREA_SPAN_M = 150  # the longest straight line across an area; farther, the line goes on from a corner
UNDER_ALONG_M = 2.5  # a line this near a bridge's or tunnel's way, and running with it, is on it or in it
UNDER_ON_M = 10  # a line on a bridge this near where it crosses one of the bridge's ways is crossing the deck, not beneath


# --- the trail folder -------------------------------------------------------

def read_json(path: Path):
    """A JSON file of the folder; a byte-order mark (some Windows editors write one) is allowed, as in the build."""
    return json.loads(path.read_text(encoding="utf-8-sig"))


def resolve_trail(arg: str | None) -> Path:
    """The folder: --trail (a name under trails/ or demo/, or a path from here), else THEMENWEG_TRAIL
    (a name, or a path from the repository, as build/trail.ts resolveTrailDir reads it), else the only
    trail under trails/, else the demo's."""
    name, base = (arg, Path.cwd()) if arg else (os.environ.get("THEMENWEG_TRAIL"), ROOT)
    if name:
        named = [p for p in (ROOT / "trails" / name, ROOT / "demo" / name) if p.exists()]
        d = named[0] if named else (base / name).resolve()
    else:
        found = [p for p in (ROOT / "trails").glob("*") if (p / "trail.json").exists()]
        if len(found) > 1:
            sys.exit("Several trails under trails/: give the folder or set THEMENWEG_TRAIL")
        found = found or [p for p in (ROOT / "demo").glob("*") if (p / "trail.json").exists()]
        if len(found) != 1:
            sys.exit("No trail under trails/: give the folder or set THEMENWEG_TRAIL")
        d = found[0]
    if not (d / "stations").is_dir():
        sys.exit("%s has no stations/ folder" % d)
    return d


class Trail:
    def __init__(self, folder: Path):
        self.dir = folder
        self.route = folder / "route.geojson"
        self.spec_file = folder / "legspec.json"
        self.trace_file = folder / "route-trace.geojson"
        self.spec = read_json(self.spec_file) if self.spec_file.exists() else {}
        for k, v in self.spec.items():  # a correction the routing doesn't know would be dropped without a word
            if k != "attach" and not re.fullmatch(r"\d+-\d+", k):
                print("legspec.json: %r is neither \"attach\" nor a leg (\"A-B\"); ignored" % k, file=sys.stderr)
            elif k != "attach":
                for x in set(v) - {"via", "avoid", "under", "keep", "note"}:
                    print("legspec.json: %s has %r, which the routing doesn't know (via, avoid, under, keep, note); ignored" % (k, x), file=sys.stderr)
        self.config = read_json(folder / "trail.json")
        self.work = CACHE / folder.name
        self.work.mkdir(parents=True, exist_ok=True)

    def station_files(self) -> list[Path]:
        """station.json of each station folder, in the build's order: station n is the n-th folder."""
        return sorted(p / "station.json" for p in (self.dir / "stations").iterdir() if p.is_dir())

    def stations(self) -> list[tuple[float, float]]:
        return [tuple(read_json(f)["position"]) for f in self.station_files()]

    def stops(self) -> list[tuple[int, tuple[float, float]]]:
        """The walk's stops, numbered as the build's legs: trail.json's start as 0 where it has one, the
        stations 1..n, its end as n + 1 where it has one ("start": back where the walk began)."""
        S, start, end = self.stations(), self.config.get("start"), self.config.get("end")
        first = tuple(start["position"]) if start and "position" in start else None
        last = (first or S[0]) if end == "start" else tuple(end["position"]) if end and "position" in end else None
        return ([(0, first)] if first else []) + list(enumerate(S, 1)) + ([(len(S) + 1, last)] if last else [])

    def trace(self) -> list[list[list[float]]]:
        return lines_of(read_json(self.trace_file)) if self.trace_file.exists() else []

    def pictures(self) -> tuple[dict, dict | None]:
        """The raster basemaps to draw on: the trail's first as the map, its next as the aerial."""
        rasters = [b for b in self.config.get("map", {}).get("basemaps", []) if b.get("tiles")]
        return (rasters[0] if rasters else OSM_MAP), (rasters[1] if len(rasters) > 1 else None)

    def bbox(self) -> tuple[float, float, float, float]:
        pts = [p for _, p in self.stops()] + [tuple(p) for l in self.trace() for p in l]
        la0, la1 = min(p[1] for p in pts), max(p[1] for p in pts)
        lo0, lo1 = min(p[0] for p in pts), max(p[0] for p in pts)
        dy = MARGIN_M / 110574
        dx = MARGIN_M / (111320 * math.cos(math.radians(la0)))
        return (round(lo0 - dx, 4), round(la0 - dy, 4), round(lo1 + dx, 4), round(la1 + dy, 4))


# --- geometry ---------------------------------------------------------------

def metres(a, b) -> float:
    """Distance between two [lon, lat] points, flat (equirectangular): right at a trail's scale, as build/legs.ts."""
    la =math.radians((a[1] + b[1]) / 2)
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(la), (a[1] - b[1]) * 110574)


def speed_limit(tags: dict) -> float | None:
    """A way's speed limit in km/h, as OSM gives it: a number (or "20 mph"), "walk", or a zone, in maxspeed
    ("CH:zone30") or, where maxspeed doesn't give one, in zone:maxspeed ("CH:30") or maxspeed:type."""
    for k in ("maxspeed", "zone:maxspeed", "maxspeed:type", "source:maxspeed"):
        v = tags.get(k, "").strip().lower()
        if v == "walk" or v.endswith("living_street"):
            return 7
        m = re.fullmatch(r"(?:[a-z]{2}:)?(?:zone:?)?(\d+) ?(mph)?", v)
        if m:
            return int(m.group(1)) * (1.609 if m.group(2) else 1)
    return None


def crossed_anywhere(tags: dict) -> bool:
    """A street people cross where they like, without crosswalks: a living street, or one at 30 km/h (20 mph) or
    less, where it isn't a bridge, a tunnel or covered."""
    if any(tags.get(k, "no") != "no" for k in ("bridge", "tunnel", "covered")):
        return False
    limit = speed_limit(tags)
    return tags.get("highway") == "living_street" or (limit is not None and limit <= 32.2)  # 20 mph is 32.19 km/h


def seg_dist(p, s) -> float:
    """Distance in metres from point p to segment s = (a, b), all [lon, lat]."""
    (a, b), la = s, math.cos(math.radians(p[1]))
    ax, ay, bx, by = (a[0] - p[0]) * la * 111320, (a[1] - p[1]) * 110574, (b[0] - p[0]) * la * 111320, (b[1] - p[1]) * 110574
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L))
    return math.hypot(ax + t * dx, ay + t * dy)


def merc(lon, lat, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def lines_of(fc) -> list[list[list[float]]]:
    out = []
    for f in fc["features"]:
        g = f["geometry"]
        out += [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
    return out


def nearest_on_lines(lines, p):
    best = (1e9,)
    la = math.cos(math.radians(p[1]))
    for l in lines:
        for a, b in zip(l, l[1:]):
            ax, ay, bx, by = (a[0] - p[0]) * la, a[1] - p[1], (b[0] - p[0]) * la, b[1] - p[1]
            dx, dy = bx - ax, by - ay
            t = 0 if dx == dy == 0 else max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
            d = math.hypot(ax + t * dx, ay + t * dy) * 111000
            if d < best[0]:
                best = (d,)
    return best[0]


# --- OSM --------------------------------------------------------------------

def _overpass(query: str) -> bytes:
    for _ in range(6):
        for host in OVERPASS:
            try:
                req = urllib.request.Request(host + "/api/interpreter", data=urllib.parse.urlencode({"data": query}).encode(), headers=UA)
                body = urllib.request.urlopen(req, timeout=70).read()
                json.loads(body)  # a server whose database is down answers 200 with an HTML error page
                return body
            except Exception as e:  # the public servers fail often; try the next
                print("overpass", host, e, file=sys.stderr)
        time.sleep(4)
    sys.exit("Overpass did not answer; try again later")


def osm(tr: Trail, kind: str, refresh: bool = False) -> list[dict]:
    """kind 'highways' (ways with geometry), 'areas' (AREAS as areas: ways with area=yes and multipolygons),
    'railbridges' (railways on bridges, which a path can pass beneath) or 'features' (named things and trees, for labels)."""
    bb = tr.bbox()
    f = CACHE / ("%s-%s.json" % (kind, hashlib.sha1(repr(bb).encode()).hexdigest()[:10]))
    if refresh or not f.exists():
        box = "%f,%f,%f,%f" % (bb[1], bb[0], bb[3], bb[2])
        if kind == "highways":
            q = '[out:json][timeout:60];way["highway"](%s);out geom;' % box
        elif kind == "railbridges":
            q = '[out:json][timeout:60];way["railway"]["bridge"](%s);out geom;' % box
        elif kind == "areas":
            h = "^(%s)$" % "|".join(AREAS)
            q = ('[out:json][timeout:60];(way["highway"~"%s"]["area"="yes"](%s);'
                 'relation["type"="multipolygon"]["highway"~"%s"](%s););out geom;') % (h, box, h, box)
        else:
            q = ('[out:json][timeout:60];(node["natural"="tree"](%s);nwr["name"](%s);nwr["tourism"](%s);nwr["historic"](%s);)'
                 ';out center tags;') % ((box,) * 4)
        f.write_bytes(_overpass(q))
        print("fetched", kind, "->", f)
    return json.loads(f.read_text(encoding="utf8"))["elements"]


def turn(o, a, b) -> float:
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def in_ring(p, ring) -> bool:
    c = False
    for a, b in zip(ring, ring[1:]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            c = not c
    return c


def closed_rings(lines: list[list[tuple]]) -> list[list[tuple]]:
    """Ways joined end to end into closed rings, as a multipolygon's members are; what closes no ring is dropped."""
    lines, rings = [l for l in lines if len(l) > 1], []
    while lines:
        r = lines.pop()
        while r[0] != r[-1]:
            for i, l in enumerate(lines):
                if l[0] == r[-1]:
                    r = r + l[1:]
                elif l[-1] == r[-1]:
                    r = r + l[-2::-1]
                elif l[-1] == r[0]:
                    r = l[:-1] + r
                elif l[0] == r[0]:
                    r = l[:0:-1] + r
                else:
                    continue
                del lines[i]
                break
            else:
                break
        if r[0] == r[-1] and len(r) > 3:
            rings.append(r)
    return rings


def walkable_areas(tr: Trail) -> list[dict]:
    """The areas people cross where they like, each as its rings ([lon, lat] rounded as the paths' nodes are): the
    outer first, then its holes, which the line keeps out of."""
    out = []
    for e in osm(tr, "areas"):
        t = e.get("tags", {})
        foot_yes = t.get("foot") in ("yes", "designated", "permissive")
        if t.get("foot") == "no" or (t.get("access") in ("private", "no") and not foot_yes):
            continue
        parts: dict = {"outer": [], "inner": []}
        if e["type"] == "way":
            parts["outer"].append(e["geometry"])
        for m in e.get("members", []):
            if m.get("type") == "way" and m.get("role") in parts and m.get("geometry"):
                parts[m["role"]].append(m["geometry"])
        rings = {k: closed_rings([[(round(c["lon"], 6), round(c["lat"], 6)) for c in g if c] for g in v]) for k, v in parts.items()}
        for outer in rings["outer"]:
            out.append({"rings": [outer] + [h for h in rings["inner"] if in_ring(h[0], outer)],
                        "highway": t["highway"], "ref": "%s %d" % (e["type"], e["id"])})
    return out


def area_edges(areas: list[dict], nodes) -> list:
    """Straight ways across each area between its corners and the paths' nodes in it or on its rim, wherever the line
    stays inside: OSM maps a square by its outline, and people cross it where they like."""
    out = []
    for ar in areas:
        la, cell = math.cos(math.radians(ar["rings"][0][0][1])), 10.0

        def xy(p):
            return p[0] * 111320 * la, p[1] * 110574

        rings = [[xy(p) for p in r] for r in ar["rings"]]
        grid: dict = {}
        for r in rings:
            for a, b in zip(r, r[1:]):
                for cx in range(int(min(a[0], b[0]) // cell), int(max(a[0], b[0]) // cell) + 1):
                    for cy in range(int(min(a[1], b[1]) // cell), int(max(a[1], b[1]) // cell) + 1):
                        grid.setdefault((cx, cy), []).append((a, b))

        def rim_near(p, q):
            return [s for cx in range(int(min(p[0], q[0]) // cell), int(max(p[0], q[0]) // cell) + 1)
                    for cy in range(int(min(p[1], q[1]) // cell), int(max(p[1], q[1]) // cell) + 1) for s in grid.get((cx, cy), ())]

        def inside(q):
            return in_ring(q, rings[0]) and not any(in_ring(q, h) for h in rings[1:])

        def on_rim(q, eps=0.3):
            for a, b in rim_near((q[0] - eps, q[1] - eps), (q[0] + eps, q[1] + eps)):
                dx, dy = b[0] - a[0], b[1] - a[1]
                L = dx * dx + dy * dy
                t = 0 if L == 0 else max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L))
                if math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) < eps:
                    return True
            return False

        def clear(p, q, L):
            near = rim_near(p, q)
            if any(turn(p, q, a) * turn(p, q, b) < 0 and turn(a, b, p) * turn(a, b, q) < 0 for a, b in near):
                return False  # through the rim
            ux, uy = (q[0] - p[0]) / L, (q[1] - p[1]) / L
            for v in {v for s in near for v in s}:  # past a corner: inside on both sides of it
                t = (v[0] - p[0]) * ux + (v[1] - p[1]) * uy
                if 0.2 < t < L - 0.2 and abs((v[0] - p[0]) * uy - (v[1] - p[1]) * ux) < 0.05:
                    if not all(inside((p[0] + ux * s, p[1] + uy * s)) for s in (t - 0.2, t + 0.2)):
                        return False
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            return inside(m) or on_rim(m)

        lo = [min(p[i] for p in ar["rings"][0]) - 1e-5 for i in (0, 1)]
        hi = [max(p[i] for p in ar["rings"][0]) + 1e-5 for i in (0, 1)]
        cand = {p for r in ar["rings"] for p in r}
        cand |= {n for n in nodes if lo[0] <= n[0] <= hi[0] and lo[1] <= n[1] <= hi[1] and (inside(xy(n)) or on_rim(xy(n)))}
        cand = sorted(cand)
        P = [xy(n) for n in cand]
        f = WALKABLE[ar["highway"]]
        for i, j in itertools.combinations(range(len(cand)), 2):
            L = math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1])
            if 0.5 <= L <= AREA_SPAN_M and clear(P[i], P[j], L):
                out.append((cand[i], cand[j], f, ar["highway"]))
    return out


# --- routing ----------------------------------------------------------------

class Router:
    def __init__(self, tr: Trail):
        self.tr = tr
        trace = tr.trace()
        pts = []
        for l in trace:  # densified to ~5 m
            for a, b in zip(l, l[1:]):
                n = max(1, int(metres(a, b) / 5))
                pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
            pts.append(tuple(l[-1]))
        self.grid: dict = {}
        for p in pts:
            self.grid.setdefault((int(p[0] * 2000), int(p[1] * 3000)), []).append(p)
        self.edges = []  # (a, b, factor, highway)
        slow, other, side = [], [], set()  # the segments of streets people cross anywhere, and of all other ways; sidewalks' nodes
        for w in osm(tr, "highways"):
            t = w["tags"]
            h = t.get("highway")
            g = [(round(c["lon"], 6), round(c["lat"], 6)) for c in w["geometry"]]
            (slow if h not in PATHS and crossed_anywhere(t) else other).extend(zip(g, g[1:]))
            foot_yes = t.get("foot") in ("yes", "designated", "permissive")
            if h not in WALKABLE or t.get("foot") == "no" or (t.get("access") in ("private", "no") and not foot_yes):
                continue
            if h == "cycleway" and not foot_yes:
                continue
            f = 2.2 if h == "service" and t.get("service") in ("parking_aisle", "driveway") else WALKABLE[h]
            self.edges += [(a, b, f, h) for a, b in zip(g, g[1:]) if a != b]
            if h == "footway" and t.get("footway") == "sidewalk":
                side.update(g)
        self.edges += self.crossings(slow, other, side)
        self.edges += area_edges(walkable_areas(tr), {p for a, b, f, h in self.edges for p in (a, b)})
        self.adj: dict = {}
        for a, b, f, h in self.edges:
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            w = metres(a, b) * f * (1 + TRACE_W * min(1.0, self.trace_dist(m) / TRACE_D))
            self.adj.setdefault(a, []).append((b, w))
            self.adj.setdefault(b, []).append((a, w))
        self.nodes = list(self.adj)

    @staticmethod
    def crossings(slow, other, side) -> list:
        """Straight ways between sidewalks' nodes up to CROSS_M apart, across a street people cross anywhere and
        across no other way: OSM joins a street's sidewalks only at its crossings and junctions."""
        if not side:
            return []
        la = math.cos(math.radians(next(iter(side))[1]))

        def xy(p):
            return p[0] * 111320 * la, p[1] * 110574

        def cell(p):
            return int(p[0] // CROSS_M), int(p[1] // CROSS_M)

        def grid(segs):
            g: dict = {}
            for a, b in segs:
                (ax, ay), (bx, by) = xy(a), xy(b)
                for cx in range(int(min(ax, bx) // CROSS_M), int(max(ax, bx) // CROSS_M) + 1):
                    for cy in range(int(min(ay, by) // CROSS_M), int(max(ay, by) // CROSS_M) + 1):
                        g.setdefault((cx, cy), []).append(((ax, ay), (bx, by)))
            return g

        def turn(o, a, b):
            return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

        def cuts(g, p, q):
            (x0, y0), (x1, y1) = cell(p), cell(q)
            return any(turn(p, q, a) * turn(p, q, b) < 0 and turn(a, b, p) * turn(a, b, q) < 0
                       for cx in range(min(x0, x1), max(x0, x1) + 1) for cy in range(min(y0, y1), max(y0, y1) + 1)
                       for a, b in g.get((cx, cy), ()))

        S, O, near = grid(slow), grid(other), {}
        for n in side:
            near.setdefault(cell(xy(n)), []).append(n)
        out = []
        for (cx, cy), here in near.items():
            for s in here:
                for dx, dy in itertools.product((-1, 0, 1), repeat=2):
                    for t in near.get((cx + dx, cy + dy), ()):
                        p, q = xy(s), xy(t)
                        if s < t and metres(s, t) <= CROSS_M and cuts(S, p, q) and not cuts(O, p, q):
                            out.append((s, t, 1.0, "crossing"))
        return out

    def trace_dist(self, p) -> float:
        if not self.grid:
            return 0.0
        best, cx, cy = 1e3, int(p[0] * 2000), int(p[1] * 3000)
        for dx in (-2, -1, 0, 1, 2):
            for dy in (-2, -1, 0, 1, 2):
                for q in self.grid.get((cx + dx, cy + dy), ()):
                    best = min(best, metres(p, q))
        return best

    def snap_edge(self, p):
        best, la = (1e9, None, None, None), math.cos(math.radians(p[1]))
        for a, b, f, h in self.edges:
            if h not in ATTACH_TO:
                continue
            ax, ay, bx, by = (a[0] - p[0]) * la, a[1] - p[1], (b[0] - p[0]) * la, b[1] - p[1]
            dx, dy = bx - ax, by - ay
            L = dx * dx + dy * dy
            t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L))
            d = math.hypot(ax + t * dx, ay + t * dy) * 111000
            if d < best[0]:
                best = (d, a, b, (round(a[0] + (b[0] - a[0]) * t, 6), round(a[1] + (b[1] - a[1]) * t, 6)))
        return best

    @staticmethod
    def dijkstra(adj, s, t, avoid=()):
        tick = itertools.count()  # breaks ties in distance, where the nodes don't compare
        dist, prev, h = {s: 0}, {}, [(0, next(tick), s)]
        while h:
            d, _, u = heapq.heappop(h)
            if u == t:
                break
            if d > dist.get(u, 1e18):
                continue
            for v, w in adj[u]:
                if avoid and v[0] != "S" and any(metres(v, (x[0], x[1])) < x[2] for x in avoid):
                    continue
                if d + w < dist.get(v, 1e18):
                    dist[v], prev[v] = d + w, u
                    heapq.heappush(h, (d + w, next(tick), v))
        if t not in dist:
            return None
        path = [t]
        while path[-1] != s:
            path.append(prev[path[-1]])
        return path[::-1]

    def legs(self) -> list[dict]:
        stops, spec = self.tr.stops(), self.tr.spec
        att = spec.get("attach", {})
        adj = {k: list(v) for k, v in self.adj.items()}
        snap, on_edge = [], {}
        for i, p in stops:
            d, a, b, q = self.snap_edge(tuple(att[str(i)]) if str(i) in att else p)
            node = ("S", i)  # a stop joins the network at the nearest point of the nearest path
            a, b = min(a, b), max(a, b)
            on_edge.setdefault((a, b), []).append((metres(q, a), node))
            snap.append((node, q))
            print("%-10s %3.0f m from the nearest path" % (stop_name(i, len(self.tr.stations())) + ":", metres(p, q)))
        coord = {n: n for n in adj}
        coord.update({n: q for n, q in snap})
        for (a, b), on in on_edge.items():  # stations on one edge are joined in their order along it, not each only to its ends
            chain = [a] + [n for _, n in sorted(on)] + [b]
            for u, v in zip(chain, chain[1:]):
                w = metres(coord[u], coord[v])
                adj.setdefault(u, []).append((v, w))
                adj.setdefault(v, []).append((u, w))
        out = []
        for k in range(1, len(stops)):
            (a, pa), (b, pb) = stops[k - 1], stops[k]
            sp = spec.get("%d-%d" % (a, b), {})
            way = [snap[k - 1][0]] + [min(self.nodes, key=lambda n: metres(n, tuple(v))) for v in sp.get("via", [])] + [snap[k][0]]
            pts = []
            for s_, t_ in zip(way, way[1:]):
                path = self.dijkstra(adj, s_, t_, [tuple(x) for x in sp.get("avoid", [])])
                if not path:
                    pts = None
                    break
                pts += path if not pts else path[1:]
            if pts is None:
                print("NO PATH %d->%d: drawn straight" % (a, b))
                out.append({"from": a, "to": b, "coordinates": [list(pa), list(pb)], "length": round(metres(pa, pb)), "straight": True})
                continue
            c = [list(coord[n]) for n in pts]
            i = 1
            while i < len(c) - 1:  # drop out-and-back spurs (a, b, a)
                if c[i - 1] == c[i + 1]:
                    del c[i:i + 2]
                    i = max(1, i - 1)
                else:
                    i += 1
            L = sum(metres(x, y) for x, y in zip(c, c[1:]))
            out.append({"from": a, "to": b, "coordinates": c, "length": round(L), "straight": False})
            print("leg %2d->%-2d %4d m" % (a, b, round(L)))
        return out


def stop_name(i: int, stations: int) -> str:
    """A stop as people say it: the start, station n, the end."""
    return "start" if i == 0 else "end" if i > stations else "station %d" % i


def intended_file(tr: Trail) -> Path:
    return tr.work / "legs_intended.json"


def fingerprint(coords) -> str:
    """The router's line for a leg, as legspec.json's `keep` records it."""
    return hashlib.sha1(json.dumps([[round(c[0], 6), round(c[1], 6)] for c in coords]).encode()).hexdigest()[:12]


def drawn_legs(tr: Trail) -> dict:
    """route.geojson's walked lines by leg ("A-B"), without heights, with their properties."""
    out = {}
    for f in (read_json(tr.route)["features"] if tr.route.exists() else []):
        p = f.get("properties") or {}
        if "from" in p and "to" in p and "drawing" not in p and f["geometry"]["type"] == "LineString":
            out["%d-%d" % (p["from"], p["to"])] = ([[c[0], c[1]] for c in f["geometry"]["coordinates"]], p)
    return out


def drawings(tr: Trail) -> list[dict]:
    """route.geojson's drawings ("drawing"): legs as the basemaps that draw roads elsewhere than the ground has them draw them."""
    return [f for f in (read_json(tr.route)["features"] if tr.route.exists() else []) if "drawing" in (f.get("properties") or {})]


def half_breadth(t: dict) -> float:
    """Half a bridge's breadth across one of its ways, metres: OSM's width where it gives one, else by kind."""
    m = re.match(r"\d+(\.\d+)?", t.get("width", ""))
    if m:
        return float(m.group()) / 2
    if "railway" in t:
        return 2.5
    if t.get("highway") in PATHS:
        return 1.25
    lanes = re.match(r"\d+", t.get("lanes", ""))
    return 1.6 * (int(lanes.group()) if lanes else 2) + (2 if t.get("sidewalk") in ("both", "left", "right", "yes") else 0)


def overhead(tr: Trail) -> dict:
    """What a line can pass beneath: OSM's highways and railways on bridges, each way with its half breadth and
    the points where a bridge meets the ground (its ways joined: joined_ways), the ways in a tunnel or covered,
    and the other ways, in the open."""
    bridges, tunnels, other = [], [], []
    for w in osm(tr, "highways") + osm(tr, "railbridges"):
        t, g = w["tags"], [(c["lon"], c["lat"]) for c in w["geometry"]]
        if t.get("bridge", "no") != "no":
            bridges.append((g, half_breadth(t)))
        if t.get("tunnel", "no") != "no" or (t.get("covered", "no") != "no" and t.get("bridge", "no") == "no"):  # a roofed bridge is walked on
            tunnels.append(g)
        elif "highway" in t:
            other.append(g)
    ends = [q for c in joined_ways([("bridge", g) for g, _ in bridges]) for q in (c[0], c[-1])]
    return {"bridges": bridges, "tunnels": tunnels, "open": other, "ends": ends}


def under_stretches(line, oh: dict, given=()) -> list[list[float]]:
    """The stretches of a line, in metres along it, that pass beneath something: through a tunnel or covered way
    it runs along (where it runs along no way in the open more nearly: a path over a tunnel), and across a
    bridge's deck from below. Crossing one of a bridge's ways is from below unless the
    line runs along a bridge's way within UNDER_ON_M of the crossing (it is on the deck) or crosses where the
    bridge meets the ground; the stretch beneath is the line's run across the deck, each way at its half breadth.
    `given`: stretches a person who knows the ground names (legspec.json "under", spec_under), added to these."""
    o = line[0]
    kx, ky = 111320 * math.cos(math.radians(o[1])), 110574
    P = [((q[0] - o[0]) * kx, (q[1] - o[1]) * ky) for q in line]
    if len(P) < 2:
        return []
    cum = [0.0]
    for a, b in zip(P, P[1:]):
        cum.append(cum[-1] + math.dist(a, b))
    box = (min(x for x, _ in P) - 50, min(y for _, y in P) - 50, max(x for x, _ in P) + 50, max(y for _, y in P) + 50)

    def local(g):
        """A way in the line's metres, where a segment of it comes near the line; else None."""
        q = [((c[0] - o[0]) * kx, (c[1] - o[1]) * ky) for c in g]
        near = any(min(a[0], b[0]) < box[2] and max(a[0], b[0]) > box[0] and min(a[1], b[1]) < box[3] and max(a[1], b[1]) > box[1]
                   for a, b in zip(q, q[1:]))
        return q if near else None
    B = [(q, h) for g, h in oh["bridges"] if (q := local(g))]
    T = [q for g in oh["tunnels"] if (q := local(g))]
    if not B and not T and not given:
        return []
    O = [q for g in oh["open"] if (q := local(g))] if T else []
    E = [((c[0] - o[0]) * kx, (c[1] - o[1]) * ky) for c in oh["ends"]]

    def dist(q, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = dx * dx + dy * dy
        t = 0 if L == 0 else max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L))
        return math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy)

    def at(s):
        """The line's point s metres along it, and its direction there."""
        i = next((k for k in range(len(P) - 1) if cum[k + 1] >= s), len(P) - 2)
        a, b = P[i], P[i + 1]
        d = cum[i + 1] - cum[i]
        t = 0 if d == 0 else (s - cum[i]) / d
        return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), ((b[0] - a[0]) / d, (b[1] - a[1]) / d) if d else (0, 0)

    def along(s, ways) -> float:
        """How near the line at s runs along one of these ways (within 30 degrees of its direction); inf if none."""
        q, (dx, dy) = at(s)
        best = math.inf
        for w in ways:
            for a, b in zip(w, w[1:]):
                L = math.dist(a, b)
                if L and abs(dx * (b[0] - a[0]) + dy * (b[1] - a[1])) / L > 0.87:
                    best = min(best, dist(q, a, b))
        return best

    def samples(s0, s1, step=1.0):
        n = max(1, int((s1 - s0) / step))
        return [s0 + (s1 - s0) * k / n for k in range(n + 1)]

    out = []
    run = None
    for s in (samples(0, cum[-1]) if T else []):
        if (d := along(s, T)) < UNDER_ALONG_M and d < along(s, O):
            run = [run[0] if run else s, s]
        elif run:
            out.append(run)
            run = None
    out = [r for r in out + ([run] if run else []) if r[1] - r[0] >= 3]

    def deck(s) -> bool:
        q, _ = at(s)
        return any(dist(q, a, b) <= h for w, h in B for a, b in zip(w, w[1:]))
    bridge_ways = [w for w, _ in B]
    for i, (a, b) in enumerate(zip(P, P[1:])):
        for w in bridge_ways:
            for c, d in zip(w, w[1:]):
                r, e = (b[0] - a[0], b[1] - a[1]), (d[0] - c[0], d[1] - c[1])
                den = r[0] * e[1] - r[1] * e[0]
                if den == 0:
                    continue
                t = ((c[0] - a[0]) * e[1] - (c[1] - a[1]) * e[0]) / den
                u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
                if not (0 < t < 1 and 0 < u < 1):
                    continue
                x = (a[0] + t * r[0], a[1] + t * r[1])
                s = cum[i] + t * (cum[i + 1] - cum[i])
                if any(math.dist(x, q) < 2 for q in E) or any(along(v, bridge_ways) < UNDER_ALONG_M for v in samples(max(0, s - UNDER_ON_M), min(cum[-1], s + UNDER_ON_M))):
                    continue
                s0 = s1 = s
                while s0 > 0 and deck(s0 - 0.5):
                    s0 -= 0.5
                while s1 < cum[-1] and deck(s1 + 0.5):
                    s1 += 0.5
                out.append([s0, s1])
    merged: list[list[float]] = []
    for s0, s1 in sorted(out + [sorted(g) for g in given]):  # pieces of one deck (a road and its sidewalks a gap apart) as one
        if merged and s0 <= merged[-1][1] + 6:
            merged[-1][1] = max(merged[-1][1], s1)
        else:
            merged.append([s0, s1])
    return [[round(s0, 1), round(min(s1, cum[-1]), 1)] for s0, s1 in merged if s1 - s0 >= 1]


def spec_under(tr: Trail, name: str, line) -> list[list[float]]:
    """legspec.json's "under" for leg `name`, in metres along this line of it."""
    def along_line(p) -> float:
        best, s = (math.inf, 0.0), 0.0
        for a, b in zip(line, line[1:]):
            d = metres(a, b)
            t = 0 if d == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * (b[0] - a[0]) * math.cos(math.radians(a[1])) ** 2
                                                    + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 * math.cos(math.radians(a[1])) ** 2 + (b[1] - a[1]) ** 2)))
            q = (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
            best = min(best, (metres(p, q), s + t * d))
            s += d
        return best[1]
    return [[along_line(a), along_line(b)] for a, b in tr.spec.get(name, {}).get("under", [])]


def stretch(line, s0: float, s1: float) -> list:
    """The part of a line from s0 to s1 metres along it."""
    out, s = [], 0.0
    for a, b in zip(line, line[1:]):
        d = metres(a, b)
        for v in (s0, s1):
            if s < v <= s + d or (v == 0 and s == 0):
                t = 0 if d == 0 else (v - s) / d
                out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        if s0 < s + d and s1 > s + d:
            out.append(tuple(b[:2]))
        s += d
    return out


def cmd_route(tr: Trail, dry: bool) -> None:
    legs, drawn, leg_drawings = Router(tr).legs(), drawn_legs(tr), drawings(tr)
    drawn_for = {}  # a leg's drawings' names
    for f in leg_drawings:
        drawn_for.setdefault("%s-%s" % (f["properties"].get("from"), f["properties"].get("to")), []).append(f["properties"]["drawing"])
    for lg in legs:
        name = "%d-%d" % (lg["from"], lg["to"])
        keep, (was, props) = tr.spec.get(name, {}).get("keep"), drawn.get(name, (None, {}))
        lg["source"] = "osm"
        if keep:  # drawn by hand: the line stays, and the router's own goes along for `render --intended`
            if not was:
                sys.exit("legspec.json keeps %s, but route.geojson has no line for it" % name)
            if keep != fingerprint(lg["coordinates"]):
                print("leg %s is kept as drawn (%d m), but the router's line has changed since it was kept (now %d m):"
                      " `render %s --intended` shows both; `keep %s` again once it is checked"
                      % (name, round(sum(metres(a, b) for a, b in zip(was, was[1:]))), lg["length"], name, name))
            lg["routed"], lg["coordinates"], lg["source"] = lg["coordinates"], was, props.get("source", "osm")
            lg["length"] = round(sum(metres(a, b) for a, b in zip(was, was[1:])))
        elif was and not lg["straight"]:  # a hand-drawn line not kept is lost here; the moves say where
            dev = max(max(nearest_on_lines([was], p) for p in lg["coordinates"]), max(nearest_on_lines([lg["coordinates"]], p) for p in was))
            if dev > 2:
                print("leg %s moves up to %.0f m from the line route.geojson has%s" % (name, dev, "".join(
                    "; its drawing %r was drawn beside the line it had: check it" % d for d in drawn_for.get(name, []))))
    for name, names in drawn_for.items():
        if name not in {"%d-%d" % (lg["from"], lg["to"]) for lg in legs}:
            print("route.geojson draws leg %s (%s), which the walk has no more: the build will refuse it" % (name, ", ".join(names)))
    intended_file(tr).write_text(json.dumps({"legs": legs}))
    # One line per leg, naming its stops: the build takes them as they are. A routed line is OSM's paths, which the
    # site credits by "source" (docs/design/trail-content.md, Sources); a kept one keeps what route.geojson says.
    fc = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"source": lg["source"], "from": lg["from"], "to": lg["to"]},
         "geometry": {"type": "LineString", "coordinates": lg["coordinates"]}} for lg in legs] + leg_drawings}
    print("%d legs, one line each, %d points%s" % (len(legs), sum(len(lg["coordinates"]) for lg in legs),
                                                    ", and %d drawn for other basemaps" % len(leg_drawings) if leg_drawings else ""))
    oh, beneath = overhead(tr), []
    for f in fc["features"]:
        p = f["properties"]
        p.pop("under", None)
        u = under_stretches(f["geometry"]["coordinates"], oh, spec_under(tr, "%s-%s" % (p["from"], p["to"]), f["geometry"]["coordinates"]))
        if u:
            p["under"] = u
            beneath.append("%s-%s%s %s" % (p["from"], p["to"], " (%s)" % p["drawing"] if "drawing" in p else "",
                                           ", ".join("%.0f-%.0f m" % (a, b) for a, b in u)))
    print("beneath something:", "; ".join(beneath) if beneath else "nowhere")
    if not dry:
        tr.route.write_text(json.dumps(fc, separators=(",", ":")), encoding="utf8")
        print("wrote", tr.route)
        try:
            cmd_heights(tr)
        except (SystemExit, OSError) as e:  # the route stands; without heights the site shows no walking times
            print("no heights (%s): route.geojson has none, so no walking times; `heights` tries again" % e)


# --- heights ----------------------------------------------------------------

PROFILE = "https://api3.geo.admin.ch/rest/services/profile.json"
HEIGHT_STEP_M = 10  # route.geojson gets a vertex at least this often, each with its height


def lv95(lon: float, lat: float) -> tuple[float, float]:
    """WGS84 to Swiss LV95, swisstopo's approximate formulas (about 1 m), which the height service needs."""
    p, l = (lat * 3600 - 169028.66) / 10000, (lon * 3600 - 26782.5) / 10000
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    n = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3
    return round(e, 2), round(n, 2)


def _profile(points: list[tuple[float, float]]) -> list[float]:
    """Terrain heights at these LV95 points from swisstopo's profile service (swissALTI3D), cached."""
    body = urllib.parse.urlencode({"geom": json.dumps({"type": "LineString", "coordinates": points}), "sr": 2056,
                                   "distinct_points": "true", "nb_points": len(points)}).encode()
    f = CACHE / ("profile-%s.json" % hashlib.sha1(body).hexdigest()[:12])
    if not f.exists():
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(PROFILE, data=body, headers=UA), timeout=60).read())
    got = {(round(r["easting"], 1), round(r["northing"], 1)): r["alts"]["COMB"] for r in json.loads(f.read_text())}
    out = []
    for e, n in points:
        z = got.get((round(e, 1), round(n, 1)))
        if z is None:
            sys.exit("the height service has no height at %.2f, %.2f (outside its coverage?)" % (e, n))
        out.append(z)
    return out


def joined_ways(ways: list[tuple[str, list]]) -> list[list]:
    """Ways of one kind joined end to end where exactly two of them meet: a bridge OSM maps in pieces, whole."""
    ends: dict = {}
    for k, g in ways:
        for q in (g[0], g[-1]):
            ends[(k, q)] = ends.get((k, q), 0) + 1
    pool, out = [(k, list(g)) for k, g in ways], []
    while pool:
        k, g = pool.pop()
        grown = True
        while grown and g[0] != g[-1]:
            grown = False
            for i, (k2, h) in enumerate(pool):
                if k2 != k:
                    continue
                if g[-1] == h[0] and ends[(k, h[0])] == 2:
                    g = g + h[1:]
                elif g[-1] == h[-1] and ends[(k, h[-1])] == 2:
                    g = g + h[-2::-1]
                elif g[0] == h[-1] and ends[(k, h[-1])] == 2:
                    g = h[:-1] + g
                elif g[0] == h[0] and ends[(k, h[0])] == 2:
                    g = h[:0:-1] + g
                else:
                    continue
                del pool[i]
                grown = True
                break
        out.append(g)
    return out


def cmd_heights(tr: Trail) -> None:
    """Gives every vertex of route.geojson its height (a third coordinate), with a vertex at least every
    HEIGHT_STEP_M, so the build can derive walking times. The heights are the terrain's (swissALTI3D), which
    under a bridge is the ground below it and over a tunnel the hill above: on a stretch OSM tags as bridge or
    tunnel the height runs straight from the structure's one end to its other, also where a leg ends on it."""
    fc = read_json(tr.route)
    ways = []  # the ways OSM tags as bridge or tunnel, by kind
    for w in osm(tr, "highways"):
        t = w["tags"]
        kind = "bridge" if t.get("bridge", "no") != "no" else "tunnel" if t.get("tunnel", "no") != "no" else None
        if kind:
            ways.append((kind, [(c["lon"], c["lat"]) for c in w["geometry"]]))
    chains = joined_ways(ways)
    over = [(c, k, s) for c, line in enumerate(chains) for k, s in enumerate(zip(line, line[1:]))]
    along = [[0.0] for _ in chains]  # each chain's length up to each of its vertices
    for c, line in enumerate(chains):
        for a, b in zip(line, line[1:]):
            along[c].append(along[c][-1] + metres(a, b))
    ends: dict = {}  # a chain's terrain heights at its two ends

    def on_over(a, b):
        """The chain and segment that the route's segment a-b lies on, where it lies on a bridge or tunnel (also
        once densified: both ends on one of its segments)."""
        for c, k, s in over:
            if seg_dist(a, s) < 0.5 and seg_dist(b, s) < 0.5:
                return c, k
        return None

    def deck(p, ref) -> float:
        """The height at p on chain ref[0], straight between the chain's ends."""
        c, k = ref
        if c not in ends:
            line = chains[c]
            ends[c] = _profile([lv95(*line[0]), lv95(*line[-1])])
        (a, b), L = chains[c][k:k + 2], along[c][-1]
        seg = metres(a, b)
        t = 0 if seg == 0 else max(0.0, min(1.0, metres(a, p) / seg))
        z0, z1 = ends[c]
        return z0 if L == 0 else z0 + (z1 - z0) * (along[c][k] + t * seg) / L

    count = 0
    for feat in fc["features"]:
        if "drawing" in (feat.get("properties") or {}):  # drawn, not walked: no walking time comes of it
            continue
        g = feat["geometry"]
        lines = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
        new_lines = []
        for line in lines:
            pts, flat = [], []  # flat[i]: the bridge or tunnel (chain, segment) the segment ending at pts[i] lies on
            for i, p in enumerate(line):
                p = (round(p[0], 6), round(p[1], 6))
                if pts:
                    a = pts[-1]
                    n = max(1, math.ceil(metres(a, p) / HEIGHT_STEP_M))
                    b = on_over(a, p)
                    count += b is not None
                    for k in range(1, n):
                        pts.append((round(a[0] + (p[0] - a[0]) * k / n, 6), round(a[1] + (p[1] - a[1]) * k / n, 6)))
                        flat.append(b)
                    flat.append(b)
                else:
                    flat.append(None)
                pts.append(p)
            xy = [lv95(*p) for p in pts]
            z: list[float] = []
            for i in range(0, len(xy), 400):
                z += _profile(xy[i:i + 400])
            for i, p in enumerate(pts):  # on a bridge or tunnel, the structure's height, not the ground's
                ref = flat[i] or (flat[i + 1] if i + 1 < len(pts) else None)
                if ref:
                    z[i] = deck(p, ref)
            new_lines.append([[p[0], p[1], round(h, 1)] for p, h in zip(pts, z)])
        g["coordinates"] = new_lines[0] if g["type"] == "LineString" else new_lines
        feat["properties"] = {**(feat.get("properties") or {}), "heightSource": "swisstopo"}
    tr.route.write_text(json.dumps(fc, separators=(",", ":")), encoding="utf8")
    print("wrote %s: heights every %d m at most; %d segments on bridges or tunnels" % (tr.route, HEIGHT_STEP_M, count))


# --- the build's own legs ---------------------------------------------------

def build_legs(tr: Trail) -> dict:
    r = subprocess.run(["node", str(ROOT / "src" / "build" / "route-legs.ts"), str(tr.dir)], capture_output=True, text=True, encoding="utf8")
    if r.returncode:
        sys.exit(r.stderr or "node failed (Node 22.18+ needed)")
    return json.loads(r.stdout)


def cmd_legs(tr: Trail) -> None:
    d = build_legs(tr)
    for l in d["legs"]:
        print("  %2d->%-2d %5d m%s" % (l["from"], l["to"], l["length"], "  STRAIGHT" if l["straight"] else ""))
    print("station to route (m):", d["report"]["offRoute"])
    print("bridges:", d["report"]["bridges"], "straight:", d["report"]["straight"])


def cmd_verify(tr: Trail) -> None:
    if not intended_file(tr).exists():
        sys.exit("run `route` first")
    built, want = build_legs(tr)["legs"], json.loads(intended_file(tr).read_text())["legs"]
    bad = 0
    for x, y in zip(built, want):
        dev = max(max(nearest_on_lines([y["coordinates"]], p) for p in x["coordinates"]),
                  max(nearest_on_lines([x["coordinates"]], p) for p in y["coordinates"]))
        flag = "" if dev < 3 and abs(x["length"] - y["length"]) <= 2 and not x["straight"] else "   <-- DIFFERS"
        bad += bool(flag)
        print("%2d->%-2d build %4d m  routed %4d m  max deviation %.1f m%s" % (x["from"], x["to"], x["length"], y["length"], dev, flag))
    print("all legs as routed" if not bad else "%d legs differ: a station attached to another path than intended; add an \"attach\" hint" % bad)


def cmd_explain(tr: Trail, name: str) -> None:
    seg = {}
    for w in osm(tr, "highways"):
        g = [(round(c["lon"], 6), round(c["lat"], 6)) for c in w["geometry"]]
        for a, b in zip(g, g[1:]):
            seg[frozenset((a, b))] = w
    areas = walkable_areas(tr)
    lg = [l for l in json.loads(intended_file(tr).read_text())["legs"] if "%d-%d" % (l["from"], l["to"]) == name][0]
    c, runs = [tuple(p) for p in lg["coordinates"]], []
    for a, b in zip(c, c[1:]):
        w = seg.get(frozenset((a, b)))
        t = w["tags"] if w else {}
        k = (w["id"] if w else None, t.get("highway"), t.get("name"), t.get("surface"), t.get("bridge"), t.get("tunnel"), t.get("foot"))
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        across = [ar for ar in areas if not w and in_ring(m, ar["rings"][0]) and not any(in_ring(m, h) for h in ar["rings"][1:])]
        if across:
            k = (across[0]["ref"], "across the %s area" % across[0]["highway"], None, None, None, None, None)
        if runs and runs[-1][0] == k:
            runs[-1][1] += metres(a, b)
        else:
            runs.append([k, metres(a, b)])
    print(name, lg["length"], "m")
    for k, d in runs:
        print("  %4.0f m  %s  (%s)" % (d, " ".join(str(x) for x in k[1:] if x), k[0] if isinstance(k[0], str) else "way %s" % k[0]))


def cmd_keep(tr: Trail, names) -> None:
    """Records in legspec.json that these legs' lines in route.geojson are drawn by hand, with the router's line now."""
    legs, drawn = {"%d-%d" % (l["from"], l["to"]): l for l in Router(tr).legs()}, drawn_legs(tr)
    spec = read_json(tr.spec_file) if tr.spec_file.exists() else {}
    for n in names:
        if n not in legs or n not in drawn:
            sys.exit("%s: the routing or route.geojson has no such leg" % n)
        spec.setdefault(n, {})["keep"] = fingerprint(legs[n]["coordinates"])
        print("%s kept as route.geojson draws it" % n)
    with open(tr.spec_file, "w", encoding="utf8", newline="") as fh:
        fh.write("{\n" + ",\n".join(" %s: %s" % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in spec.items()) + "\n}\n")


def cmd_place(tr: Trail, n: int, lon: float, lat: float) -> None:
    f = tr.station_files()[n - 1]
    s = f.read_text(encoding="utf8")
    new, k = re.subn(r'("position"\s*:\s*\[\s*)[-0-9.]+(\s*,\s*)[-0-9.]+',
                     lambda m: "%s%.6f%s%.6f" % (m.group(1), lon, m.group(2), lat), s, count=1)
    if k != 1:
        sys.exit("no position in %s" % f)
    with open(f, "w", encoding="utf8", newline="") as fh:
        fh.write(new)
    print("station %d -> %.6f, %.6f" % (n, lon, lat))


# --- pictures ---------------------------------------------------------------

def pillow():
    """PIL's modules, or the one line that says how to get them."""
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        sys.exit("pip install pillow")
    return Image, ImageDraw, ImageFont


def _tile(basemap: dict, z: int, x: int, y: int) -> bytes:
    url = basemap["tiles"][0]
    f = CACHE / "tiles" / hashlib.sha1(url.encode()).hexdigest()[:10] / str(z) / str(x) / str(y)
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(url.format(z=z, x=x, y=y), headers=UA), timeout=60).read())
    return f.read_bytes()


def draw(out: Path, bb, pad_m, basemap: dict, zoom=18, scale=1, legs=(), osm_lines=(), stations=(), labels=(), cand=(),
         what="leg as the build computes it"):
    """bb = (lon0, lat0, lon1, lat1). zoom is the detail wanted: beyond the basemap's maxzoom its tiles are enlarged."""
    Image, ImageDraw, ImageFont = pillow()
    zt = min(zoom, basemap.get("maxzoom", 19))
    ts = basemap.get("tileSize", 256)
    k = 2 ** (zoom - zt) * scale * 256 / ts  # enlargement of a tile pixel
    la = bb[1]
    pad = (pad_m / (111320 * math.cos(math.radians(la))), pad_m / 110574)
    x0, y1 = merc(bb[0] - pad[0], bb[1] - pad[1], zt)
    x1, y0 = merc(bb[2] + pad[0], bb[3] + pad[1], zt)
    tx0, tx1, ty0, ty1 = int(x0), int(x1), int(y0), int(y1)
    im = Image.new("RGB", ((tx1 - tx0 + 1) * ts, (ty1 - ty0 + 1) * ts))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            im.paste(Image.open(io.BytesIO(_tile(basemap, zt, tx, ty))).convert("RGB"), ((tx - tx0) * ts, (ty - ty0) * ts))
    box = [int(v) for v in ((x0 - tx0) * ts, (y0 - ty0) * ts, (x1 - tx0) * ts, (y1 - ty0) * ts)]
    im = im.crop(box).resize((int((box[2] - box[0]) * k), int((box[3] - box[1]) * k)), Image.LANCZOS)
    dr = ImageDraw.Draw(im, "RGBA")
    try:
        font = ImageFont.truetype("arial.ttf", 22)
    except Exception:
        font = ImageFont.load_default()

    def px(p):
        X, Y = merc(p[0], p[1], zt)
        return ((X - x0) * ts * k, (Y - y0) * ts * k)
    for l, col in osm_lines:
        dr.line([px(p) for p in l], fill=col, width=3)
    for lg in legs:
        dr.line([px(p) for p in lg["coordinates"]], fill=(255, 120, 0, 215), width=9)
        for s0, s1 in lg.get("under", ()):
            dr.line([px(p) for p in stretch(lg["coordinates"], s0, s1)], fill=(110, 0, 170, 255), width=5)
    for c in cand:
        dr.line([px(p) for p in c], fill=(255, 0, 255, 255), width=5)
    for i, s in stations:
        q = px(s)
        if -50 < q[0] < im.width + 50 and -50 < q[1] < im.height + 50:
            dr.ellipse([q[0] - 12, q[1] - 12, q[0] + 12, q[1] + 12], fill=(255, 255, 0, 255), outline=(0, 0, 0, 255), width=3)
            dr.text((q[0] + 15, q[1] - 15), str(i), fill=(0, 0, 0, 255), font=font, stroke_width=3, stroke_fill=(255, 255, 255, 255))
    for p, txt in labels:
        q = px(p)
        dr.ellipse([q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5], outline=(0, 255, 255, 255), width=3)
        dr.text((q[0] + 8, q[1] + 4), txt, fill=(0, 0, 0, 255), font=font, stroke_width=2, stroke_fill=(0, 255, 255, 255))
    mpp = 156543.03 * math.cos(math.radians(la)) / 2 ** zt * 256 / ts / k
    dr.rectangle([20, im.height - 40, 20 + 50 / mpp, im.height - 30], fill=(0, 0, 0, 255))
    dr.text((20, im.height - 75), "50 m   orange = %s, purple = beneath something, blue = OSM paths, yellow = stations" % what
            + (", magenta = the router's line of a kept leg" if cand else ""),
            fill=(0, 0, 0, 255), font=font, stroke_width=2, stroke_fill=(255, 255, 255, 255))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out)
    return im


def osm_overlay(tr: Trail):
    cols = {"footway": (0, 110, 255, 230), "path": (0, 110, 255, 230), "steps": (150, 0, 200, 230), "pedestrian": (0, 170, 200, 230),
            "track": (0, 150, 0, 230), "cycleway": (0, 170, 200, 230)}
    return [([(g["lon"], g["lat"]) for g in w["geometry"]], cols.get(w["tags"].get("highway"), (110, 110, 110, 200))) for w in osm(tr, "highways")]


def cmd_render(tr: Trail, names, aerial, with_osm, intended, overview, out: Path) -> None:
    legs = json.loads(intended_file(tr).read_text())["legs"] if intended else build_legs(tr)["legs"]
    st = tr.stops()
    basemap, air = tr.pictures()
    if aerial:
        if not air:
            sys.exit("--aerial: trail.json names no second raster basemap (an aerial) to draw on")
        basemap = air
    ov = osm_overlay(tr) if with_osm else []
    # The legs as the picture's basemap draws them: a drawing in place of the walked line where the basemap names one.
    name = basemap.get("drawing")
    drawn = {"%s-%s" % (f["properties"]["from"], f["properties"]["to"]): f["geometry"]["coordinates"]
             for f in drawings(tr) if name and f["properties"]["drawing"] == name}
    oh = overhead(tr)
    legs = [{**l, "coordinates": drawn.get("%d-%d" % (l["from"], l["to"]), l["coordinates"])} for l in legs]
    for l in legs:
        l["under"] = under_stretches(l["coordinates"], oh, spec_under(tr, "%d-%d" % (l["from"], l["to"]), l["coordinates"]))
    todo = [("overview", legs)] if overview else [("%02d-%02d" % (l["from"], l["to"]), [l]) for l in legs if not names or "%d-%d" % (l["from"], l["to"]) in names]
    for name, ls in todo:
        c = [p for l in ls for p in l["coordinates"]]
        bb = (min(p[0] for p in c), min(p[1] for p in c), max(p[0] for p in c), max(p[1] for p in c))
        extent = max(metres((bb[0], bb[1]), (bb[2], bb[1])), metres((bb[0], bb[1]), (bb[0], bb[3]))) + 70
        z = 18 if not aerial else 19
        sc = max(1, int(1500 * 0.404 / extent * 2 ** (z - 18)))  # about 1500 px on the long side
        f = out / ("leg_%s%s.png" % (name, "_air" if aerial else "")) if not overview else out / "overview.png"
        draw(f, bb, 35, basemap, z, sc if not overview else 1, ls, ov, st, cand=[l["routed"] for l in ls if l.get("routed")],
             what="leg as routed, or as drawn where kept" if intended else "leg as the build computes it")
        print(f)


def cmd_view(tr: Trail, n: int, radius: float) -> None:
    Image = pillow()[0]
    S = tr.stations()
    p = S[n - 1]
    ov = []
    for e in osm(tr, "features"):
        t = e.get("tags", {})
        c = (e["lon"], e["lat"]) if e["type"] == "node" else (e["center"]["lon"], e["center"]["lat"])
        if metres(c, p) > radius * 1.5:
            continue
        if t.get("species"):
            ov.append((c, t["species"][:14]))
        elif "name" in t and not t.get("shop") and t.get("amenity") not in ("restaurant", "cafe", "fast_food", "bar", "pharmacy", "parking") and (e["type"] != "way" or "building" in t):
            ov.append((c, t["name"][:22]))
    out = tr.work / "view"
    panels = [draw(out / ("_%d.png" % i), (p[0], p[1], p[0], p[1]), radius, b, 20, 1, (), (), [(n, p)], ov)
              for i, b in enumerate(b for b in tr.pictures() if b)]
    im = Image.new("RGB", (sum(a.width for a in panels) + 10 * (len(panels) - 1), panels[0].height), "white")
    x = 0
    for a in panels:
        im.paste(a, (x, 0))
        x += a.width + 10
    f = out / ("station_%02d.png" % n)
    im.save(f)
    print(f)


def cmd_arrivals(tr: Trail, radius: float) -> None:
    """Candidates for trail.json arrivals (docs/design/trail-content.md, Arrival points), from the fetched OSM data."""
    S = tr.stations()
    rank = {"station": 0, "halt": 0, "platform": 1, "stop_position": 2}
    found: dict[tuple[str, str], tuple[int, tuple[float, float]]] = {}

    def add(kind: str, name: str, c: tuple[float, float], r: int) -> None:
        if min(metres(c, p) for p in S) <= radius and ((kind, name) not in found or r < found[(kind, name)][0]):
            found[(kind, name)] = (r, c)

    for e in osm(tr, "features"):
        t = e.get("tags", {})
        c = (e["lon"], e["lat"]) if e["type"] == "node" else (e["center"]["lon"], e["center"]["lat"])
        name = t.get("name", "")
        if t.get("railway") in ("station", "halt") or (t.get("train") == "yes" and t.get("public_transport")):
            add("train", name, c, rank.get(t.get("railway") or t.get("public_transport"), 3))
        elif t.get("highway") == "bus_stop" or (t.get("bus") == "yes" and t.get("public_transport")):
            add("bus", name, c, rank.get(t.get("public_transport"), 3))
        elif t.get("amenity") == "parking":
            add("parking", name, c, 0)
    for e in osm(tr, "highways"):
        if e.get("tags", {}).get("highway") == "elevator":
            g = e.get("geometry", [])
            add("lift", e["tags"].get("name", "(no name, way %d)" % e["id"]), (sum(q["lon"] for q in g) / len(g), sum(q["lat"] for q in g) / len(g)), 0)
    for (kind, name), (_, c) in sorted(found.items(), key=lambda kv: (kv[0][0], min(metres(kv[1][1], p) for p in S))):
        d, n = min((metres(c, p), i + 1) for i, p in enumerate(S))
        print('%-8s %-36s [%.6f, %.6f]  %4d m from %d' % (kind, name, c[0], c[1], d, n))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["fetch", "route", "heights", "verify", "render", "view", "explain", "keep", "place", "legs", "arrivals"])
    ap.add_argument("args", nargs="*", help="leg names A-B (render, explain, keep), or N [radius] (view), or N lon lat (place), or [radius] (arrivals)")
    ap.add_argument("--trail", help="trail folder (name under trails/ or demo/, or a path)")
    ap.add_argument("--dry", action="store_true", help="route: do not write route.geojson")
    ap.add_argument("--aerial", action="store_true", help="render: on the aerial (the trail's second raster basemap) instead of the map")
    ap.add_argument("--osm", action="store_true", help="render: draw the OSM paths")
    ap.add_argument("--intended", action="store_true", help="render: the routed legs, not what the build computes from route.geojson")
    ap.add_argument("--overview", action="store_true", help="render: the whole trail in one picture")
    ap.add_argument("--out", help="render: output folder (default .cache/route/<trail>/out)")
    ap.add_argument("--refresh", action="store_true", help="fetch: download again")
    a = ap.parse_args()
    tr = Trail(resolve_trail(a.trail))
    if a.command == "fetch":
        osm(tr, "highways", a.refresh)
        osm(tr, "areas", a.refresh)
        osm(tr, "railbridges", a.refresh)
        osm(tr, "features", a.refresh)
    elif a.command == "route":
        cmd_route(tr, a.dry)
    elif a.command == "heights":
        cmd_heights(tr)
    elif a.command == "verify":
        cmd_verify(tr)
    elif a.command == "legs":
        cmd_legs(tr)
    elif a.command == "explain":
        cmd_explain(tr, a.args[0])
    elif a.command == "keep":
        cmd_keep(tr, a.args)
    elif a.command == "place":
        cmd_place(tr, int(a.args[0]), float(a.args[1]), float(a.args[2]))
    elif a.command == "view":
        cmd_view(tr, int(a.args[0]), float(a.args[1]) if len(a.args) > 1 else 50)
    elif a.command == "arrivals":
        cmd_arrivals(tr, float(a.args[0]) if a.args else 400)
    elif a.command == "render":
        cmd_render(tr, set(a.args), a.aerial, a.osm, a.intended, a.overview, Path(a.out) if a.out else tr.work / "out")


if __name__ == "__main__":
    main()
