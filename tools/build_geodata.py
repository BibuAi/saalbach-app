#!/usr/bin/env python3
"""Baut src/data/resort.json (Karte) und src/data/graph.json (Routing) aus OpenStreetMap + Intermaps.

Aufruf:  python tools/build_geodata.py
Die App lädt den Live-Status zur Laufzeit; diese Datei liefert nur Linien/Positionen
und einen `key`, über den Geometrie und Live-Status verknüpft werden.
"""
import json, math, re, sys, unicodedata, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "resort.json"
GRAPH_OUT = ROOT / "src" / "data" / "graph.json"
ELEV_URL = "https://api.open-meteo.com/v1/elevation"
LIVE_URL = "https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data?lang=de"
OVERPASS_MIRRORS = ["https://overpass-api.de/api/interpreter",
                    "https://overpass.private.coffee/api/interpreter",
                    "https://overpass.kumi.systems/api/interpreter",
                    "https://overpass-api.de/api/interpreter"]
UA = {"User-Agent": "pistenradar-build/2.0"}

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


# ---------------------------------------------------------------- Routing-Graph
def elevations(points):
    """DEM-Höhe: EU-DEM 25 m (OpenTopoData, 1 Anfrage/s), Fallback Open-Meteo. Mit Cache."""
    import time
    cache_file = ROOT / "tools" / ".cache" / "elevation.json"
    cache = json.loads(cache_file.read_text(encoding="utf-8")) if cache_file.exists() else {}
    key = lambda p: f"{p[0]:.5f},{p[1]:.5f}"
    todo = [p for p in points if key(p) not in cache]
    todo = list({key(p): p for p in todo}.values())
    print(f"Höhen: {len(points)} Punkte, {len(todo)} neu")
    for i in range(0, len(todo), 100):
        chunk = todo[i:i + 100]
        locs = "|".join(key(p) for p in chunk)
        for attempt in range(8):
            try:
                url = "https://api.opentopodata.org/v1/eudem25m?" + urllib.parse.urlencode({"locations": locs})
                res = fetch(url)["results"]
                vals = [r["elevation"] for r in res]
                if any(v is None for v in vals):
                    raise ValueError("Lücke im DEM")
                break
            except Exception as ex:
                print("opentopodata", ex)
                try:
                    url = ELEV_URL + "?" + urllib.parse.urlencode({
                        "latitude": ",".join(f"{p[0]:.5f}" for p in chunk),
                        "longitude": ",".join(f"{p[1]:.5f}" for p in chunk)})
                    vals = fetch(url)["elevation"]
                    break
                except Exception as ex2:
                    print("open-meteo", ex2)
                    time.sleep(10 + attempt * 20)
        else:
            sys.exit("Keine Höhendaten erreichbar")
        for p, v in zip(chunk, vals):
            cache[key(p)] = v
        cache_file.write_text(json.dumps(cache), encoding="utf-8")
        print(f"  {min(i + 100, len(todo))}/{len(todo)}")
        time.sleep(1.2)
    return [cache[key(p)] for p in points]


def path_len(pts):
    return sum(dist_m(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def build_graph(raw_lifts, raw_pistes, huts):
    """Knoten = Kreuzungen/Enden von Pisten + Liftstationen. Kanten:
    piste (bergab gerichtet nach DEM), lift (Tal -> Berg), walk (kurze Übergänge)."""
    use = {}
    coord = {}
    for _, _, nodes, pts in raw_pistes:
        for i, (nid, p) in enumerate(zip(nodes, pts)):
            use[nid] = use.get(nid, 0) + (2 if i in (0, len(nodes) - 1) else 1)
            coord[nid] = p
    stations = []  # (lift-index, 'bottom'|'top', [lat, lon])
    for li, (_, _, nodes, pts) in enumerate(raw_lifts):
        stations.append((li, 0, pts[0]))
        stations.append((li, 1, pts[-1]))
    # Pistenknoten nahe einer Liftstation werden Kreuzungen (Einstieg/Ausstieg)
    near_station = set()
    for _, _, nodes, pts in raw_pistes:
        for _, _, sp in stations:
            best, bd = None, 150.0
            for nid, p in zip(nodes, pts):
                d = dist_m(p, sp)
                if d < bd:
                    best, bd = nid, d
            if best is not None:
                near_station.add(best)
    junction = {n for n, c in use.items() if c >= 2} | near_station

    node_ids, nodes_out = {}, []
    def nid_for(key, p):
        if key not in node_ids:
            node_ids[key] = len(nodes_out)
            nodes_out.append([round(p[0], 5), round(p[1], 5)])
        return node_ids[key]

    segs = []  # (a, b, pts, kind, ref, diff)
    for ref, diff, nodes, pts in raw_pistes:
        start = 0
        for i in range(1, len(nodes)):
            if nodes[i] in junction or i == len(nodes) - 1:
                a, b = nid_for(nodes[start], pts[start]), nid_for(nodes[i], pts[i])
                if a != b:
                    segs.append((a, b, pts[start:i + 1], "p", ref, diff))
                start = i
    lift_nodes = []
    for key, kind, nodes, pts in raw_lifts:
        a = nid_for(("L", key, nodes[0]), pts[0])
        b = nid_for(("L", key, nodes[-1]), pts[-1])
        lift_nodes.append((a, b))
        segs.append((a, b, [pts[0], pts[-1]], "l", key, kind))

    ele = elevations(nodes_out)
    for i, e in enumerate(ele):
        nodes_out[i].append(round(e))

    edges = []
    def add(a, b, kind, pts, ref=None, extra=None):
        e = {"a": a, "b": b, "k": kind, "m": round(path_len(pts))}
        if ref:
            e["r"] = ref
        if extra:
            e["d"] = extra
        if kind != "w":
            e["g"] = [[round(p[0], 5), round(p[1], 5)] for p in simplify(pts, 6.0)]
        edges.append(e)

    for a, b, pts, kind, ref, extra in segs:
        if kind == "l":
            if ele[a] > ele[b] + 15:  # falsch herum gezeichnet
                a, b, pts = b, a, pts[::-1]
            add(a, b, "l", pts, ref, extra)
            continue
        dh = ele[a] - ele[b]
        if dh >= 6:
            add(a, b, "p", pts, ref, extra)
        elif dh <= -6:
            add(b, a, "p", pts[::-1], ref, extra)
        else:  # flach: beide Richtungen (Ziehwege, Querungen)
            add(a, b, "p", pts, ref, extra)
            add(b, a, "p", pts[::-1], ref, extra)

    # Übergänge: Liftstation <-> nahe Pistenknoten, Lücken zwischen Pisten
    piste_nodes = sorted({e["a"] for e in edges if e["k"] == "p"} | {e["b"] for e in edges if e["k"] == "p"})
    station_nodes = {n for pair in lift_nodes for n in pair}
    grid = {}
    for n in piste_nodes:
        lat, lon = nodes_out[n][0], nodes_out[n][1]
        grid.setdefault((int(lat * 500), int(lon * 300)), []).append(n)
    def near(n, radius):
        lat, lon = nodes_out[n][0], nodes_out[n][1]
        gy, gx = int(lat * 500), int(lon * 300)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for m in grid.get((gy + dy, gx + dx), []):
                    if m != n:
                        d = dist_m(nodes_out[n], nodes_out[m])
                        if d <= radius:
                            yield m, d
    seen = set()
    def walk(a, b, d):
        if (a, b) in seen:
            return
        seen.add((a, b))
        edges.append({"a": a, "b": b, "k": "w", "m": round(d)})
    for s in station_nodes:
        cand = sorted(near(s, 220), key=lambda x: x[1])[:6]
        for m, d in cand:
            walk(s, m, d)
            walk(m, s, d)
    for n in piste_nodes:
        for m, d in near(n, 35):
            walk(n, m, d)
    # Im Ort zu Fuß zwischen Talstationen (z. B. Saalbach: Kohlmais <-> Schattberg X-press)
    bottoms = [a for a, b in lift_nodes if ele[a] < 1200]
    for i, a in enumerate(bottoms):
        for b in bottoms[i + 1:]:
            d = dist_m(nodes_out[a], nodes_out[b])
            if 0 < d < 700:
                walk(a, b, d)
                walk(b, a, d)

    hut_nodes = {}
    for h in huts:
        best = sorted(((dist_m([h["lat"], h["lon"]], nodes_out[n]), n) for n in piste_nodes + sorted(station_nodes)))[:3]
        hut_nodes[h["key"]] = [n for d, n in best if d < 250]
    return {"nodes": nodes_out, "edges": edges, "huts": hut_nodes}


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
out body geom;"""
    body = urllib.parse.urlencode({"data": q}).encode()
    cache = ROOT / "tools" / ".cache" / "osm.json"
    osm = None
    if "--cached" in sys.argv and cache.exists():
        osm = json.loads(cache.read_text(encoding="utf-8"))
    for mirror in ([] if osm else OVERPASS_MIRRORS):
        try:
            osm = fetch(mirror, body)["elements"]
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(osm), encoding="utf-8")
            break
        except Exception as ex:  # Overpass ist oft überlastet -> nächster Spiegel
            print(f"{mirror}: {ex}")
    if osm is None:
        sys.exit("Overpass nicht erreichbar")
    raw_lifts, raw_pistes = [], []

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
            raw_lifts.append((key, t["aerialway"], el["nodes"], pts))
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
            raw_pistes.append((ref, t.get("piste:difficulty") or "unknown", el["nodes"], pts))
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
    graph = build_graph(raw_lifts, raw_pistes, huts)
    GRAPH_OUT.write_text(json.dumps(graph, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"graph: {len(graph['nodes'])} Knoten, {len(graph['edges'])} Kanten, {GRAPH_OUT.stat().st_size // 1024} KB")
    missing = sorted(set(live_lifts) - matched_lifts)
    print(f"lifts {len(lifts)} (live {len(live_lifts)}), pistes {len(pistes)}, huts {len(huts)}/{len(live_huts)}")
    print("ohne Geometrie:", [live_lifts[k] for k in missing])
    print(f"{OUT} {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
