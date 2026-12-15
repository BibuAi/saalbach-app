import Foundation
import CoreLocation
import MapKit

/// Statische Geometrie aus OpenStreetMap (gebündelt als resort.json).
struct ResortGeo {
    struct Lift: Identifiable {
        let id = UUID()
        let key: String
        let name: String
        let kind: String
        let coords: [CLLocationCoordinate2D]
        let mapPoints: [MKMapPoint]

        /// OSM-Konvention: Liftlinien sind von unten nach oben gezeichnet.
        var bottom: CLLocationCoordinate2D { coords.first! }
        var top: CLLocationCoordinate2D { coords.last! }
        var mid: CLLocationCoordinate2D { coords[coords.count / 2] }
        var isGondola: Bool { kind == "gondola" || kind == "cable_car" }
    }

    struct Piste: Identifiable {
        let id = UUID()
        let ref: String?
        let difficulty: Difficulty
        let name: String?
        let coords: [CLLocationCoordinate2D]
        let mapPoints: [MKMapPoint]
    }

    struct Hut: Identifiable {
        var id: String { key }
        let key: String
        let name: String
        let coordinate: CLLocationCoordinate2D
    }

    let lifts: [Lift]
    let pistes: [Piste]
    let huts: [Hut]
    let liftsByKey: [String: [Lift]]
    let hutsByKey: [String: Hut]

    static let shared: ResortGeo = ResortGeo.load()

    static let center = CLLocationCoordinate2D(latitude: 47.415, longitude: 12.635)
    static let overviewRegion = MKCoordinateRegion(
        center: center,
        span: MKCoordinateSpan(latitudeDelta: 0.16, longitudeDelta: 0.32))

    private struct RawFile: Decodable {
        struct RawLift: Decodable { let key: String; let name: String; let kind: String; let pts: [[Double]] }
        struct RawPiste: Decodable { let ref: String?; let diff: String; let name: String?; let pts: [[Double]] }
        struct RawHut: Decodable { let key: String; let name: String; let lat: Double; let lon: Double }
        let lifts: [RawLift]
        let pistes: [RawPiste]
        let huts: [RawHut]
    }

    private static func load() -> ResortGeo {
        guard let url = Bundle.main.url(forResource: "resort", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let raw = try? JSONDecoder().decode(RawFile.self, from: data) else {
            return ResortGeo(lifts: [], pistes: [], huts: [], liftsByKey: [:], hutsByKey: [:])
        }
        func coords(_ pts: [[Double]]) -> [CLLocationCoordinate2D] {
            pts.compactMap { $0.count >= 2 ? CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) : nil }
        }
        let lifts = raw.lifts.compactMap { l -> Lift? in
            let c = coords(l.pts)
            guard c.count >= 2 else { return nil }
            return Lift(key: l.key, name: l.name, kind: l.kind, coords: c, mapPoints: c.map(MKMapPoint.init))
        }
        let pistes = raw.pistes.compactMap { p -> Piste? in
            let c = coords(p.pts)
            guard c.count >= 2 else { return nil }
            return Piste(ref: p.ref, difficulty: Difficulty(osm: p.diff), name: p.name, coords: c,
                         mapPoints: c.map(MKMapPoint.init))
        }
        let huts = raw.huts.map {
            Hut(key: $0.key, name: $0.name, coordinate: CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon))
        }
        return ResortGeo(lifts: lifts, pistes: pistes, huts: huts,
                         liftsByKey: Dictionary(grouping: lifts, by: \.key),
                         hutsByKey: Dictionary(huts.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a }))
    }

    /// Kürzeste Distanz (m) eines Punkts zu einer Linie.
    static func distance(from p: CLLocationCoordinate2D, to line: [MKMapPoint]) -> Double {
        let mp = MKMapPoint(p)
        var best = Double.greatestFiniteMagnitude
        for i in 0..<(line.count - 1) {
            let d = segmentDistance(mp, line[i], line[i + 1])
            if d < best { best = d }
        }
        // MKMapPoint-Einheiten -> Meter
        return best * MKMetersPerMapPointAtLatitude(p.latitude)
    }

    static func segmentDistance(_ p: MKMapPoint, _ a: MKMapPoint, _ b: MKMapPoint) -> Double {
        let dx = b.x - a.x, dy = b.y - a.y
        let len2 = dx * dx + dy * dy
        var t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0
        t = max(0, min(1, t))
        let x = a.x + t * dx - p.x, y = a.y + t * dy - p.y
        return (x * x + y * y).squareRoot()
    }

    /// Bestimmt, welcher Lift zu einer Bergfahrt von `start` nach `end` passt.
    func matchLift(start: CLLocationCoordinate2D, end: CLLocationCoordinate2D,
                   samples: [CLLocationCoordinate2D]) -> Lift? {
        let s = CLLocation(latitude: start.latitude, longitude: start.longitude)
        let e = CLLocation(latitude: end.latitude, longitude: end.longitude)
        var best: (Lift, Double)?
        for lift in lifts {
            let b = CLLocation(latitude: lift.bottom.latitude, longitude: lift.bottom.longitude)
            let t = CLLocation(latitude: lift.top.latitude, longitude: lift.top.longitude)
            let ds = s.distance(from: b), de = e.distance(from: t)
            guard ds < 300, de < 300 else { continue }
            let score = ds + de
            if best == nil || score < best!.1 { best = (lift, score) }
        }
        if let best { return best.0 }
        // Fallback: mittlere Distanz der Stichproben zur Liftlinie
        guard !samples.isEmpty else { return nil }
        var fallback: (Lift, Double)?
        for lift in lifts {
            let mean = samples.reduce(0) { $0 + ResortGeo.distance(from: $1, to: lift.mapPoints) } / Double(samples.count)
            if mean < 70, fallback == nil || mean < fallback!.1 { fallback = (lift, mean) }
        }
        return fallback?.0
    }

    /// Lift in der Nähe (für die Live-Anzeige "Im Lift").
    func nearestLift(to p: CLLocationCoordinate2D, within meters: Double) -> Lift? {
        var best: (Lift, Double)?
        for lift in lifts {
            let d = ResortGeo.distance(from: p, to: lift.mapPoints)
            if d < meters, best == nil || d < best!.1 { best = (lift, d) }
        }
        return best?.0
    }
}

enum Difficulty: String, CaseIterable, Codable {
    case novice, easy, intermediate, advanced, freeride, unknown

    init(osm: String) {
        switch osm {
        case "novice": self = .novice
        case "easy": self = .easy
        case "intermediate": self = .intermediate
        case "advanced", "expert": self = .advanced
        case "freeride", "extreme": self = .freeride
        default: self = .unknown
        }
    }

    init(intermaps: String?, subtitle: String) {
        switch intermaps {
        case "easy": self = .easy
        case "medium": self = .intermediate
        case "difficult": self = .advanced
        default: self = subtitle.localizedCaseInsensitiveContains("route") ? .freeride : .unknown
        }
    }

    var label: String {
        switch self {
        case .novice: return "Übungsgelände"
        case .easy: return "Blau · leicht"
        case .intermediate: return "Rot · mittel"
        case .advanced: return "Schwarz · schwer"
        case .freeride: return "Skiroute"
        case .unknown: return "Piste"
        }
    }
}
