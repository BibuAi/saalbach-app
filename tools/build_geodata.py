#!/usr/bin/env python3
"""Baut App/Resources/resort.json aus OpenStreetMap (Geometrie) + Intermaps (Schlüssel).

Aufruf:  python tools/build_geodata.py
Die App lädt den Live-Status zur Laufzeit; diese Datei liefert nur Linien/Positionen
und einen `key`, über den Geometrie und Live-Status verknüpft werden.
"""
import json, math, re, sys, unicodedata, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "App" / "Resources" / "resort.json"
LIVE_URL = "https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data?lang=de"
OVERPASS_MIRRORS = ["https://overpass-api.de/api/interpreter",
                    "https://overpass.private.coffee/api/interpreter",
                    "https://overpass.kumi.systems/api/interpreter",
                    "https://overpass-api.de/api/interpreter"]
UA = {"User-Agent": "pistenradar-build/1.0"}

# Großer Rahmen (inkl. zellamseeXpress), Kern-Rahmen für Pisten/Hütten
BBOX = (47.30, 12.45, 47.52, 12.84)
CORE = (47.355, 12.47, 47.50, 12.80)
LIFT_KINDS = {"gondola", "chair_lift", "cable_car", "drag_lift", "t-bar", "j-bar",
              "platter", "rope_tow", "magic_carpet", "mixed_lift"}
# OSM-Name -> Intermaps-Titel, wo Ref/Name nicht eindeutig passen
ALIASES = {
    "Oberschwarzachlift I": "A7 Oberschwarzachlifte",
    "Oberschwarzachlift II": "A7 Oberschwarzachlifte",
    "Reiterkogelbahn II": "D1b Reiterkogel II",
    "Babylift Viehhofen": "I6 Übungslift Viehhofen",
    "Babylift Vorderglemm": "I5 Übungslift Vorderglemm",
    "zellamseeXpress I": "zellamseeXpress Sektion I",
    "zellamseeXpress II": "zellamseeXpress Sektion II",
}
CODE_RE = re.compile(r"^[A-Z]\d{1,2}[a-z]?$")


def fetch(url, data=None):
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read().decode("utf-8"))


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = s.replace("bahn", "").replace("lift", "").replace("express", "").replace("x-press", "")
    return re.sub(r"[^a-z0-9]", "", s)


def live_lift_key(title):
    first = (title or "").split(" ")[0]
    return first if CODE_RE.match(first) else norm(title)


def norm_slope(n):
    n = (n or "").strip().lower()
    return n.lstrip("0") or n


def in_box(lat, lon, b):
    return b[0] <= lat <= b[2] and b[1] <= lon <= b[3]


def dist_m(a, b):
    dy = (a[0] - b[0]) * 111_320
    dx = (a[1] - b[1]) * 111_320 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)


def simplify(pts, eps=4.0):
    """Douglas-Peucker in Metern."""
    if len(pts) < 3:
        return pts
    def perp(p, a, b):
        if a == b:
            return dist_m(p, a)
        ax, ay = 0.0, 0.0
        k = 111_320 * math.cos(math.radians(a[0]))
        bx, by = (b[1] - a[1]) * k, (b[0] - a[0]) * 111_320
        px, py = (p[1] - a[1]) * k, (p[0] - a[0]) * 111_320
        t = max(0, min(1, ((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by)))
        return math.hypot(px - t * bx, py - t * by)
    dmax, idx = 0.0, 0
    for i in range(1, len(pts) - 1):
        d = perp(pts[i], pts[0], pts[-1])
        if d > dmax:
            dmax, idx = d, i
    if dmax > eps:
        return simplify(pts[: idx + 1], eps)[:-1] + simplify(pts[idx:], eps)
    return [pts[0], pts[-1]]


def main():
    live = fetch(LIVE_URL)
    live_lifts = {live_lift_key(l["popup"]["title"]): l["popup"]["title"] for l in live["lifts"]}
    live_slopes = {norm_slope(s["popup"].get("number") or s["popup"]["title"]) for s in live["slopes"]}
    live_huts = {norm(p["popup"]["title"]): p["popup"]["title"] for p in live["pois"].get("202", [])}

    s, w, n, e = BBOX
    q = f"""[out:json][timeout:180];
(
  way["aerialway"]({s},{w},{n},{e});
  way["piste:type"="downhill"]({s},{w},{n},{e});
  nwr["amenity"~"restaurant|cafe|bar|pub|biergarten"]({s},{w},{n},{e});
  nwr["tourism"="alpine_hut"]({s},{w},{n},{e});
);
out tags geom;"""
    body = urllib.parse.urlencode({"data": q}).encode()
    osm = None
    for mirror in OVERPASS_MIRRORS:
        try:
            osm = fetch(mirror, body)["elements"]
            break
        except Exception as ex:  # Overpass ist oft überlastet -> nächster Spiegel
            print(f"{mirror}: {ex}")
    if osm is None:
        sys.exit("Overpass nicht erreichbar")

    lifts, pistes, huts = [], [], []
    matched_lifts = set()
    by_norm = {}
    for k, title in live_lifts.items():
        by_norm[norm(title)] = k
        if CODE_RE.match(title.split(" ")[0]):
            by_norm[norm(" ".join(title.split(" ")[1:]))] = k

    for el in osm:
        t = el.get("tags", {})
        geom = el.get("geometry")
        if el["type"] == "way" and t.get("aerialway") in LIFT_KINDS and geom:
            ref = (t.get("ref") or "").strip()
            name = t.get("name") or ""
            key = ref if ref in live_lifts else by_norm.get(norm(name))
            if not key and name in ALIASES:
                key = live_lift_key(ALIASES[name])
            if not key:
                continue
            pts = [[round(p["lat"], 5), round(p["lon"], 5)] for p in geom]
            matched_lifts.add(key)
            lifts.append({"key": key, "name": name or live_lifts[key], "kind": t["aerialway"],
                          "pts": simplify(pts, 2.0)})
        elif el["type"] == "way" and t.get("piste:type") == "downhill" and geom:
            pts = [[round(p["lat"], 5), round(p["lon"], 5)] for p in geom]
            c = pts[len(pts) // 2]
            if not in_box(c[0], c[1], CORE) or (c[0] < 47.36 and c[1] > 12.70):
                continue
            ref = norm_slope(t.get("piste:ref") or t.get("ref"))
            if ref and "," in ref:
                ref = ref.split(",")[0].strip()
            if ref and ref not in live_slopes:
                ref = None
            pistes.append({"ref": ref, "diff": t.get("piste:difficulty") or "unknown",
                           "name": t.get("piste:name") or t.get("name"),
                           "pts": simplify(pts, 4.0)})
        elif t.get("amenity") or t.get("tourism") == "alpine_hut":
            name = t.get("name")
            if not name:
                continue
            lat, lon = el.get("lat"), el.get("lon")
            if lat is None and geom:
                lat = sum(p["lat"] for p in geom) / len(geom)
                lon = sum(p["lon"] for p in geom) / len(geom)
            elif lat is None and el.get("bounds"):
                b = el["bounds"]
                lat, lon = (b["minlat"] + b["maxlat"]) / 2, (b["minlon"] + b["maxlon"]) / 2
            if lat is None or not in_box(lat, lon, CORE):
                continue
            nn = norm(name)
            key = nn if nn in live_huts else next(
                (k for k in live_huts if len(k) > 4 and (k in nn or nn in k)), None)
            if key and not any(h["key"] == key for h in huts):
                huts.append({"key": key, "name": live_huts[key], "lat": round(lat, 5), "lon": round(lon, 5)})

    lifts.sort(key=lambda l: l["key"])
    out = {"source": "© OpenStreetMap contributors (ODbL)", "lifts": lifts, "pistes": pistes, "huts": huts}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    missing = sorted(set(live_lifts) - matched_lifts)
    print(f"lifts {len(lifts)} (live {len(live_lifts)}), pistes {len(pistes)}, huts {len(huts)}/{len(live_huts)}")
    print("ohne Geometrie:", [live_lifts[k] for k in missing])
    print(f"{OUT} {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
