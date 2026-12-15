import Foundation
import CoreLocation
import SwiftData

/// Erzeugt einen synthetischen Skitag – nur für Screenshots/Tests
/// (Startparameter `-demoData YES`), normale Nutzer sehen das nie.
enum DemoData {
    static var isEnabled: Bool { UserDefaults.standard.bool(forKey: "demoData") }

    @MainActor
    static func insertIfNeeded(context: ModelContext) {
        guard isEnabled else { return }
        let count = (try? context.fetchCount(FetchDescriptor<SkiDay>())) ?? 0
        guard count == 0 else { return }
        let geo = ResortGeo.shared
        let pts = makeTrack(geo: geo)
        guard pts.count > 10 else { return }
        let analysis = TrackAnalyzer.analyze(pts, geo: geo)
        context.insert(SkiDay(start: pts[0].date, end: pts[pts.count - 1].date, points: pts, analysis: analysis))
        try? context.save()
    }

    static func makeTrack(geo: ResortGeo) -> [TrackPoint] {
        let cal = Calendar.current
        var t = cal.date(bySettingHour: 9, minute: 5, second: 0, of: Date())!.timeIntervalSince1970
        var pts: [TrackPoint] = []
        var alt = 1050.0
        let plan: [[String]] = [["B1", "B2"], ["B2"], ["C1"], ["B2"], ["D1", "D1b"]]
        for (round, keys) in plan.enumerated() {
            var upCoords: [CLLocationCoordinate2D] = []
            let startAlt = alt
            for key in keys {
                guard let lift = geo.liftsByKey[key]?.first else { continue }
                // Bergfahrt mit 5 m/s
                let seg = resample(lift.coords, step: 10)
                let rise = 450.0
                for (i, c) in seg.enumerated() {
                    let a = alt + rise * Double(i) / Double(max(1, seg.count - 1))
                    pts.append(TrackPoint(t: t, lat: c.latitude, lon: c.longitude, alt: a, spd: 5, acc: 5))
                    t += 2
                }
                alt += rise
                upCoords += seg
                t += 60 // Ausstieg
            }
            guard upCoords.count > 2 else { continue }
            // Abfahrt: neben der Lifttrasse in Schwüngen zurück ins Tal
            let down = Array(upCoords.reversed())
            let drop = alt - startAlt
            var phase = Double(round)
            for (i, c) in down.enumerated() where i % 2 == 0 {
                phase += 0.35
                let off = 0.0011 * sin(phase) + 0.0009
                let speed = 11 + 6 * sin(Double(i) / 17) + Double(round)
                let a = alt - drop * Double(i) / Double(down.count - 1)
                pts.append(TrackPoint(t: t, lat: c.latitude + off * 0.6, lon: c.longitude + off,
                                      alt: a, spd: speed, acc: 4))
                t += 20 / max(speed, 1) * 2
            }
            alt = startAlt
            t += 240
        }
        return pts
    }

    private static func resample(_ coords: [CLLocationCoordinate2D], step: Double) -> [CLLocationCoordinate2D] {
        var out: [CLLocationCoordinate2D] = []
        for i in 0..<(coords.count - 1) {
            let a = CLLocation(latitude: coords[i].latitude, longitude: coords[i].longitude)
            let b = CLLocation(latitude: coords[i + 1].latitude, longitude: coords[i + 1].longitude)
            let n = max(1, Int(a.distance(from: b) / step))
            for k in 0..<n {
                let f = Double(k) / Double(n)
                out.append(CLLocationCoordinate2D(
                    latitude: coords[i].latitude + (coords[i + 1].latitude - coords[i].latitude) * f,
                    longitude: coords[i].longitude + (coords[i + 1].longitude - coords[i].longitude) * f))
            }
        }
        if let last = coords.last { out.append(last) }
        return out
    }
}
