import Foundation
import CoreLocation
import CoreMotion
import SwiftUI
import SwiftData

@MainActor
final class TrackingManager: NSObject, ObservableObject {
    enum State: String, Codable { case idle, recording, paused }

    @Published private(set) var state: State = .idle
    @Published private(set) var points: [TrackPoint] = []
    @Published private(set) var analysis: TrackAnalysis?
    @Published private(set) var currentSpeed: Double = 0      // m/s
    @Published private(set) var currentAltitude: Double?
    @Published private(set) var currentLiftName: String?
    @Published private(set) var startDate: Date?
    @Published private(set) var lastLocation: CLLocation?
    @Published var authorization: CLAuthorizationStatus = .notDetermined
    @AppStorage("batterySaver") var batterySaver = false

    private let manager = CLLocationManager()
    private let altimeter = CMAltimeter()
    private var baroBase: Double?          // relative Höhe beim ersten GPS-Fix
    private var gpsBase: Double?
    private var relAltitude: Double?
    private var altOffset: Double = 0      // langsame Drift-Korrektur Richtung GPS
    private var lastAnalysis = Date.distantPast
    private var lastSave = Date.distantPast
    private let geo = ResortGeo.shared

    private static var activeURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("active-track.json")
    }

    private struct ActiveFile: Codable {
        var state: State
        var start: Date
        var points: [TrackPoint]
    }

    override init() {
        super.init()
        manager.delegate = self
        manager.activityType = .fitness
        manager.pausesLocationUpdatesAutomatically = false
        authorization = manager.authorizationStatus
        restoreActive()
    }

    // MARK: Steuerung

    func requestPermission() {
        manager.requestWhenInUseAuthorization()
    }

    /// Nur Position für die Karte (ohne Aufzeichnung).
    func startPreviewLocation() {
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        if state == .idle {
            manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
            manager.distanceFilter = 15
            manager.startUpdatingLocation()
        }
    }

    func stopPreviewLocation() {
        if state == .idle { manager.stopUpdatingLocation() }
    }

    func start() {
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        if state == .idle {
            points = []
            analysis = nil
            startDate = Date()
            baroBase = nil
            gpsBase = nil
            altOffset = 0
        }
        state = .recording
        configureForRecording()
        persistActive(force: true)
    }

    func pause() {
        state = .paused
        manager.stopUpdatingLocation()
        altimeter.stopRelativeAltitudeUpdates()
        persistActive(force: true)
    }

    /// Beendet die Aufzeichnung und speichert den Tag (falls sinnvoll).
    @discardableResult
    func stop(context: ModelContext) -> SkiDay? {
        manager.stopUpdatingLocation()
        altimeter.stopRelativeAltitudeUpdates()
        manager.allowsBackgroundLocationUpdates = false
        defer {
            state = .idle
            points = []
            analysis = nil
            startDate = nil
            currentLiftName = nil
            try? FileManager.default.removeItem(at: Self.activeURL)
        }
        guard points.count > 10, let start = startDate else { return nil }
        let result = TrackAnalyzer.analyze(points, geo: geo)
        let day = SkiDay(start: start, end: points.last?.date ?? Date(), points: points, analysis: result)
        context.insert(day)
        try? context.save()
        return day
    }

    func discard() {
        manager.stopUpdatingLocation()
        altimeter.stopRelativeAltitudeUpdates()
        state = .idle
        points = []
        analysis = nil
        startDate = nil
        try? FileManager.default.removeItem(at: Self.activeURL)
    }

    private func configureForRecording() {
        manager.desiredAccuracy = batterySaver ? kCLLocationAccuracyNearestTenMeters : kCLLocationAccuracyBest
        manager.distanceFilter = batterySaver ? 12 : 4
        if Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") != nil {
            manager.allowsBackgroundLocationUpdates = true
            manager.showsBackgroundLocationIndicator = true
        }
        manager.startUpdatingLocation()
        if CMAltimeter.isRelativeAltitudeAvailable() {
            altimeter.startRelativeAltitudeUpdates(to: .main) { [weak self] data, _ in
                guard let data else { return }
                Task { @MainActor in self?.relAltitude = data.relativeAltitude.doubleValue }
            }
        }
    }

    // MARK: Verarbeitung

    private func handle(_ loc: CLLocation) {
        lastLocation = loc
        guard state == .recording else { return }
        guard loc.horizontalAccuracy > 0, loc.horizontalAccuracy <= 35,
              abs(loc.timestamp.timeIntervalSinceNow) < 15 else { return }

        // Höhe: Barometer (präzise relativ) + GPS (absolut) fusionieren
        var altitude = loc.altitude
        if let rel = relAltitude {
            if baroBase == nil, loc.verticalAccuracy > 0, loc.verticalAccuracy < 25 {
                baroBase = rel
                gpsBase = loc.altitude
            }
            if let bb = baroBase, let gb = gpsBase {
                let baroAlt = gb + (rel - bb) + altOffset
                if loc.verticalAccuracy > 0, loc.verticalAccuracy < 15 {
                    altOffset += (loc.altitude - baroAlt) * 0.01
                }
                altitude = baroAlt
            }
        }

        if let last = points.last {
            let dt = loc.timestamp.timeIntervalSince1970 - last.t
            if dt <= 0 { return }
            let d = TrackAnalyzer.haversine(last, TrackPoint(t: 0, lat: loc.coordinate.latitude,
                                                              lon: loc.coordinate.longitude, alt: 0, spd: 0, acc: 0))
            if d / dt > 55 { return } // > 200 km/h: GPS-Sprung
        }

        let p = TrackPoint(t: loc.timestamp.timeIntervalSince1970, lat: loc.coordinate.latitude,
                           lon: loc.coordinate.longitude, alt: altitude,
                           spd: loc.speed >= 0 && (loc.speedAccuracy < 0 || loc.speedAccuracy < 4) ? loc.speed : -1,
                           acc: loc.horizontalAccuracy)
        points.append(p)
        currentSpeed = max(0, loc.speed)
        currentAltitude = altitude

        if Date().timeIntervalSince(lastAnalysis) > 10 {
            lastAnalysis = Date()
            reanalyze()
        }
        persistActive(force: false)
    }

    private func reanalyze() {
        let snapshot = points
        let geo = self.geo
        Task.detached(priority: .utility) {
            let result = TrackAnalyzer.analyze(snapshot, geo: geo)
            await MainActor.run {
                self.analysis = result
                if let last = result.segments.last, last.kind == .lift,
                   Date().timeIntervalSince(last.end) < 60 {
                    self.currentLiftName = last.liftName ?? "Lift"
                } else {
                    self.currentLiftName = nil
                }
            }
        }
    }

    // MARK: Persistenz der laufenden Aufzeichnung

    private func persistActive(force: Bool) {
        guard force || Date().timeIntervalSince(lastSave) > 30, let start = startDate else { return }
        lastSave = Date()
        let file = ActiveFile(state: state, start: start, points: points)
        let url = Self.activeURL
        Task.detached(priority: .background) {
            try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            if let data = try? JSONEncoder.iso.encode(file) { try? data.write(to: url, options: .atomic) }
        }
    }

    private func restoreActive() {
        guard let data = try? Data(contentsOf: Self.activeURL),
              let file = try? JSONDecoder.iso.decode(ActiveFile.self, from: data),
              Date().timeIntervalSince(file.start) < 16 * 3600 else {
            try? FileManager.default.removeItem(at: Self.activeURL)
            return
        }
        points = file.points
        startDate = file.start
        state = .paused
        analysis = TrackAnalyzer.analyze(points, geo: geo)
        if file.state == .recording {
            // App wurde während der Aufzeichnung beendet -> automatisch weiter
            start()
        }
    }

    var elapsed: TimeInterval {
        guard let s = startDate else { return 0 }
        return (points.last?.date ?? Date()).timeIntervalSince(s)
    }
}

extension TrackingManager: CLLocationManagerDelegate {
    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            for loc in locations { self.handle(loc) }
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in self.authorization = status }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}
