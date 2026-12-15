import Foundation
import CoreLocation

struct TrackPoint: Codable, Hashable {
    var t: TimeInterval      // seit 1970
    var lat: Double
    var lon: Double
    var alt: Double          // fusionierte Höhe (Barometer + GPS)
    var spd: Double          // m/s, -1 = unbekannt
    var acc: Double          // horizontale Genauigkeit in m

    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
    var date: Date { Date(timeIntervalSince1970: t) }
}

struct TrackSegment: Identifiable, Hashable, Codable {
    enum Kind: String, Codable { case run, lift, other }
    var id: Int { startIndex }
    let kind: Kind
    let startIndex: Int
    let endIndex: Int
    let start: Date
    let end: Date
    let distance: Double
    let verticalDown: Double
    let verticalUp: Double
    let maxSpeed: Double
    let liftKey: String?
    let liftName: String?

    var duration: TimeInterval { end.timeIntervalSince(start) }
    var avgSpeed: Double { duration > 0 ? distance / duration : 0 }
}

struct DayStats: Codable, Hashable {
    var runs = 0
    var liftRides = 0
    var distance = 0.0         // auf Abfahrten (m)
    var totalDistance = 0.0
    var descent = 0.0
    var ascent = 0.0
    var maxSpeed = 0.0         // m/s
    var skiTime = 0.0          // s auf Abfahrten
    var liftTime = 0.0
    var totalTime = 0.0
    var topAltitude = 0.0
    var avgRunSpeed: Double { skiTime > 0 ? distance / skiTime : 0 }
}

struct TrackAnalysis {
    let segments: [TrackSegment]
    let stats: DayStats
    let liftCounts: [(name: String, key: String, count: Int)]
}

enum TrackAnalyzer {
    /// Teilt den Track in Abfahrten und Liftfahrten auf.
    static func analyze(_ pts: [TrackPoint], geo: ResortGeo) -> TrackAnalysis {
        guard pts.count >= 3 else {
            return TrackAnalysis(segments: [], stats: DayStats(), liftCounts: [])
        }
        let n = pts.count
        let alt = smoothedAltitudes(pts, window: 20)

        // Vertikalgeschwindigkeit über ±30 s
        var vz = [Double](repeating: 0, count: n)
        var lo = 0, hi = 0
        for i in 0..<n {
            while lo < i && pts[i].t - pts[lo].t > 30 { lo += 1 }
            if hi < i { hi = i }
            while hi + 1 < n && pts[hi + 1].t - pts[i].t <= 30 { hi += 1 }
            let dt = pts[hi].t - pts[lo].t
            vz[i] = dt > 5 ? (alt[hi] - alt[lo]) / dt : 0
        }

        // Rohklassifikation pro Punkt
        var cls = [TrackSegment.Kind](repeating: .other, count: n)
        for i in 0..<n {
            if vz[i] > 0.35 { cls[i] = .lift }
            else if vz[i] < -0.25 || (vz[i] < 0 && pts[i].spd > 4) { cls[i] = .run }
        }

        // In Blöcke zusammenfassen
        var blocks: [(kind: TrackSegment.Kind, a: Int, b: Int)] = []
        var s = 0
        for i in 1...n {
            if i == n || cls[i] != cls[s] {
                blocks.append((cls[s], s, i - 1))
                s = i
            }
        }

        // Kurze Unterbrechungen (< 60 s) zwischen gleichartigen Blöcken schließen
        var merged: [(kind: TrackSegment.Kind, a: Int, b: Int)] = []
        for blk in blocks {
            if var last = merged.last {
                let gapShort = pts[blk.b].t - pts[blk.a].t < 60
                if blk.kind == last.kind {
                    last.b = blk.b
                    merged[merged.count - 1] = last
                    continue
                }
                if gapShort && blk.kind == .other {
                    // kurze Pause: vorläufig an den vorherigen Block hängen
                    last.b = blk.b
                    merged[merged.count - 1] = last
                    continue
                }
            }
            merged.append(blk)
        }
        // Erneut gleiche Nachbarn verschmelzen
        var blocks2: [(kind: TrackSegment.Kind, a: Int, b: Int)] = []
        for blk in merged {
            if var last = blocks2.last, last.kind == blk.kind {
                last.b = blk.b
                blocks2[blocks2.count - 1] = last
            } else {
                blocks2.append(blk)
            }
        }

        // Segmente bauen + Mindestgrößen prüfen
        var segments: [TrackSegment] = []
        for blk in blocks2 {
            var dist = 0.0, up = 0.0, down = 0.0, vmax = 0.0
            for i in blk.a..<blk.b {
                let d = haversine(pts[i], pts[i + 1])
                dist += d
                let dh = alt[i + 1] - alt[i]
                if dh > 0 { up += dh } else { down -= dh }
            }
            vmax = maxSpeed(pts, blk.a, blk.b)
            let netUp = alt[blk.b] - alt[blk.a]
            let duration = pts[blk.b].t - pts[blk.a].t
            var kind = blk.kind
            if kind == .lift && (netUp < 40 || duration < 60) { kind = .other }
            if kind == .run && -netUp < 30 { kind = .other }

            var liftKey: String?, liftName: String?
            if kind == .lift {
                let step = max(1, (blk.b - blk.a) / 12)
                let samples = stride(from: blk.a, through: blk.b, by: step).map { pts[$0].coordinate }
                if let lift = geo.matchLift(start: pts[blk.a].coordinate, end: pts[blk.b].coordinate, samples: samples) {
                    liftKey = lift.key
                    liftName = lift.name
                }
            }
            segments.append(TrackSegment(
                kind: kind, startIndex: blk.a, endIndex: blk.b,
                start: pts[blk.a].date, end: pts[blk.b].date,
                distance: dist, verticalDown: down, verticalUp: up,
                maxSpeed: kind == .lift ? 0 : vmax, liftKey: liftKey, liftName: liftName))
        }

        // Benachbarte "other"-Segmente zusammenführen
        var finalSegs: [TrackSegment] = []
        for seg in segments {
            if let last = finalSegs.last, last.kind == .other, seg.kind == .other {
                finalSegs[finalSegs.count - 1] = TrackSegment(
                    kind: .other, startIndex: last.startIndex, endIndex: seg.endIndex,
                    start: last.start, end: seg.end, distance: last.distance + seg.distance,
                    verticalDown: last.verticalDown + seg.verticalDown, verticalUp: last.verticalUp + seg.verticalUp,
                    maxSpeed: max(last.maxSpeed, seg.maxSpeed), liftKey: nil, liftName: nil)
            } else {
                finalSegs.append(seg)
            }
        }

        var stats = DayStats()
        var counts: [String: (name: String, count: Int)] = [:]
        for seg in finalSegs {
            stats.totalDistance += seg.distance
            switch seg.kind {
            case .run:
                stats.runs += 1
                stats.distance += seg.distance
                stats.descent += seg.verticalDown
                stats.skiTime += seg.duration
                stats.maxSpeed = max(stats.maxSpeed, seg.maxSpeed)
            case .lift:
                stats.liftRides += 1
                stats.ascent += seg.verticalUp
                stats.liftTime += seg.duration
                let key = seg.liftKey ?? "?"
                let name = seg.liftName ?? "Unbekannter Lift"
                counts[key] = (name, (counts[key]?.count ?? 0) + 1)
            case .other:
                break
            }
        }
        stats.totalTime = pts[n - 1].t - pts[0].t
        stats.topAltitude = alt.max() ?? 0
        let liftCounts = counts.map { (name: $0.value.name, key: $0.key, count: $0.value.count) }
            .sorted { $0.count > $1.count }
        return TrackAnalysis(segments: finalSegs, stats: stats, liftCounts: liftCounts)
    }

    static func smoothedAltitudes(_ pts: [TrackPoint], window: TimeInterval) -> [Double] {
        let n = pts.count
        var out = [Double](repeating: 0, count: n)
        var lo = 0, hi = 0
        var sum = 0.0
        // gleitender Mittelwert über ±window/2 Sekunden
        for i in 0..<n {
            while hi < n && pts[hi].t - pts[i].t <= window / 2 { sum += pts[hi].alt; hi += 1 }
            while pts[i].t - pts[lo].t > window / 2 { sum -= pts[lo].alt; lo += 1 }
            out[i] = sum / Double(hi - lo)
        }
        return out
    }

    /// Robuste Topspeed: Median aus 3 aufeinanderfolgenden GPS-Geschwindigkeiten, max. 160 km/h.
    static func maxSpeed(_ pts: [TrackPoint], _ a: Int, _ b: Int) -> Double {
        guard b - a >= 2 else { return max(0, pts[a].spd) }
        var best = 0.0
        for i in (a + 1)..<b {
            let trio = [pts[i - 1].spd, pts[i].spd, pts[i + 1].spd].sorted()
            let med = trio[1]
            if med > best && med < 44.5 && pts[i].acc <= 20 { best = med }
        }
        return best
    }

    static func haversine(_ a: TrackPoint, _ b: TrackPoint) -> Double {
        let r = 6_371_000.0
        let dLat = (b.lat - a.lat) * .pi / 180
        let dLon = (b.lon - a.lon) * .pi / 180
        let la1 = a.lat * .pi / 180, la2 = b.lat * .pi / 180
        let h = sin(dLat / 2) * sin(dLat / 2) + cos(la1) * cos(la2) * sin(dLon / 2) * sin(dLon / 2)
        return 2 * r * asin(min(1, h.squareRoot()))
    }
}
