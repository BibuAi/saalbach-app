import SwiftUI
import MapKit

enum MapSelection: Identifiable, Equatable {
    case lift(String)
    case piste(ref: String?, difficulty: Difficulty, name: String?)
    case hut(String)

    var id: String {
        switch self {
        case .lift(let k): return "l-\(k)"
        case .piste(let r, let d, let n): return "p-\(r ?? "")-\(d.rawValue)-\(n ?? "")"
        case .hut(let k): return "h-\(k)"
        }
    }
}

enum MapStyleOption: String, CaseIterable, Identifiable {
    case standard, satellite, topo
    var id: String { rawValue }
    var label: String {
        switch self {
        case .standard: return "Karte"
        case .satellite: return "Satellit 3D"
        case .topo: return "Topo"
        }
    }
}

struct TrackLine: Equatable {
    var coordinates: [CLLocationCoordinate2D]
    var isLift: Bool
    static func == (a: TrackLine, b: TrackLine) -> Bool {
        a.isLift == b.isLift && a.coordinates.count == b.coordinates.count
            && a.coordinates.last?.latitude == b.coordinates.last?.latitude
    }
}

/// MKMapView-Wrapper: Pisten nach Schwierigkeit, Lifte nach Live-Status, Hütten, eigener Track.
struct ResortMapView: UIViewRepresentable {
    let geo: ResortGeo
    let snapshot: LiveSnapshot?
    var style: MapStyleOption = .standard
    var showClosed = true
    var showHuts = true
    var showLiftLabels = true
    var track: [TrackLine] = []
    var focus: MapFocus?
    var fitTrack = false
    var interactive = true
    var onSelect: ((MapSelection) -> Void)?

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        map.delegate = context.coordinator
        map.showsUserLocation = interactive
        map.showsCompass = true
        map.showsScale = true
        map.pointOfInterestFilter = .excludingAll
        map.isRotateEnabled = interactive
        map.isScrollEnabled = interactive
        map.isZoomEnabled = interactive
        map.isPitchEnabled = interactive
        map.setRegion(ResortGeo.overviewRegion, animated: false)
        map.register(LabelAnnotationView.self, forAnnotationViewWithReuseIdentifier: LabelAnnotationView.reuseID)
        map.register(HutAnnotationView.self, forAnnotationViewWithReuseIdentifier: HutAnnotationView.reuseID)
        if interactive {
            let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleTap(_:)))
            tap.delegate = context.coordinator
            map.addGestureRecognizer(tap)
        }
        context.coordinator.apply(to: map, parent: self, force: true)
        if interactive && focus == nil {
            // Leicht geneigte 3D-Ansicht über dem Glemmtal
            map.camera = MKMapCamera(lookingAtCenter: CLLocationCoordinate2D(latitude: 47.405, longitude: 12.64),
                                     fromDistance: 26_000, pitch: 55, heading: 0)
        }
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        context.coordinator.apply(to: map, parent: self, force: false)
    }

    // MARK: - Coordinator

    final class Coordinator: NSObject, MKMapViewDelegate, UIGestureRecognizerDelegate {
        var parent: ResortMapView
        private var styles: [ObjectIdentifier: LineStyle] = [:]
        private var baseOverlays: [MKOverlay] = []
        private var trackOverlays: [MKOverlay] = []
        private var tileOverlay: MKTileOverlay?
        private var annotations: [MKAnnotation] = []
        private var lastSnapshotDate: Date?
        private var lastShowClosed: Bool?
        private var lastShowHuts: Bool?
        private var lastLabels: Bool?
        private var lastStyle: MapStyleOption?
        private var lastTrack: [TrackLine] = []
        private var lastFocusID: UUID?
        private var didFitTrack = false

        struct LineStyle {
            let color: UIColor
            let width: CGFloat
            let dash: [NSNumber]?
            let outline: Bool
        }

        init(_ parent: ResortMapView) { self.parent = parent }

        func apply(to map: MKMapView, parent: ResortMapView, force: Bool) {
            self.parent = parent
            if force || lastStyle != parent.style {
                lastStyle = parent.style
                applyStyle(map)
                // Tile-Overlay verändert die Reihenfolge -> Linien neu zeichnen
                rebuildBase(map)
            }
            if force || lastSnapshotDate != parent.snapshot?.fetchedAt || lastShowClosed != parent.showClosed
                || lastShowHuts != parent.showHuts || lastLabels != parent.showLiftLabels {
                lastSnapshotDate = parent.snapshot?.fetchedAt
                lastShowClosed = parent.showClosed
                lastShowHuts = parent.showHuts
                lastLabels = parent.showLiftLabels
                rebuildBase(map)
            }
            if force || lastTrack != parent.track {
                lastTrack = parent.track
                rebuildTrack(map)
            }
            if let focus = parent.focus, focus.id != lastFocusID {
                lastFocusID = focus.id
                applyFocus(focus, map: map)
            }
        }

        private func applyStyle(_ map: MKMapView) {
            if let t = tileOverlay { map.removeOverlay(t); tileOverlay = nil }
            switch parent.style {
            case .standard:
                let cfg = MKStandardMapConfiguration(elevationStyle: .realistic, emphasisStyle: .muted)
                cfg.pointOfInterestFilter = .excludingAll
                map.preferredConfiguration = cfg
            case .satellite:
                let cfg = MKHybridMapConfiguration(elevationStyle: .realistic)
                cfg.pointOfInterestFilter = .excludingAll
                map.preferredConfiguration = cfg
            case .topo:
                map.preferredConfiguration = MKStandardMapConfiguration(elevationStyle: .flat)
                let tiles = TopoTileOverlay()
                tiles.canReplaceMapContent = true
                map.addOverlay(tiles, level: .aboveLabels)
                tileOverlay = tiles
            }
        }

        private func rebuildBase(_ map: MKMapView) {
            map.removeOverlays(baseOverlays)
            map.removeAnnotations(annotations)
            baseOverlays.removeAll()
            annotations.removeAll()
            styles.removeAll()

            let snap = parent.snapshot
            // Pisten gruppiert nach (Schwierigkeit, Status) -> wenige MKMultiPolylines
            var groups: [String: (Difficulty, LiveStatus, [MKPolyline])] = [:]
            for piste in parent.geo.pistes {
                let status = snap?.slopeStatus(ref: piste.ref) ?? .unknown
                if !parent.showClosed && status == .closed { continue }
                let key = "\(piste.difficulty.rawValue)-\(status.rawValue)"
                let line = MKPolyline(coordinates: piste.coords, count: piste.coords.count)
                groups[key, default: (piste.difficulty, status, [])].2.append(line)
            }
            // Reihenfolge: geschlossene unten, dann leicht -> schwer
            let order: [Difficulty] = [.unknown, .novice, .easy, .freeride, .intermediate, .advanced]
            let sorted = groups.values.sorted { a, b in
                if (a.1 == .closed) != (b.1 == .closed) { return a.1 == .closed }
                return (order.firstIndex(of: a.0) ?? 0) < (order.firstIndex(of: b.0) ?? 0)
            }
            for (diff, status, lines) in sorted {
                let multi = MKMultiPolyline(lines)
                let closed = status == .closed
                styles[ObjectIdentifier(multi)] = LineStyle(
                    color: Theme.uiColor(diff).withAlphaComponent(closed ? 0.35 : 0.9),
                    width: diff == .freeride ? 2.5 : 3.5,
                    dash: diff == .freeride || closed ? [6, 5] : nil,
                    outline: false)
                baseOverlays.append(multi)
            }

            // Lifte
            for lift in parent.geo.lifts {
                let status = snap?.liftStatus(key: lift.key) ?? .unknown
                if !parent.showClosed && status == .closed { continue }
                let casing = MKPolyline(coordinates: lift.coords, count: lift.coords.count)
                styles[ObjectIdentifier(casing)] = LineStyle(color: .white, width: 6, dash: nil, outline: true)
                let line = MKPolyline(coordinates: lift.coords, count: lift.coords.count)
                styles[ObjectIdentifier(line)] = LineStyle(
                    color: Theme.uiColor(status), width: 3,
                    dash: lift.isGondola ? nil : [2, 4], outline: false)
                baseOverlays.append(casing)
                baseOverlays.append(line)
                if parent.showLiftLabels, !annotations.contains(where: { ($0 as? LiftAnnotation)?.key == lift.key }) {
                    let ann = LiftAnnotation(key: lift.key, title: lift.key.count <= 4 ? lift.key : String(lift.name.prefix(10)),
                                             status: status, coordinate: lift.top)
                    annotations.append(ann)
                }
            }
            map.addOverlays(baseOverlays, level: .aboveLabels)

            if parent.showHuts {
                for hut in parent.geo.huts {
                    let status = snap?.hutsByKey[hut.key]?.status ?? .unknown
                    annotations.append(HutAnnotation(key: hut.key, title: hut.name, status: status, coordinate: hut.coordinate))
                }
            }
            map.addAnnotations(annotations)
            // Track bleibt oben
            if !trackOverlays.isEmpty {
                map.removeOverlays(trackOverlays)
                map.addOverlays(trackOverlays, level: .aboveLabels)
            }
        }

        private func rebuildTrack(_ map: MKMapView) {
            map.removeOverlays(trackOverlays)
            trackOverlays.removeAll()
            for t in parent.track where t.coordinates.count >= 2 {
                let line = MKPolyline(coordinates: t.coordinates, count: t.coordinates.count)
                styles[ObjectIdentifier(line)] = LineStyle(
                    color: t.isLift ? UIColor.darkGray : UIColor(Theme.track),
                    width: t.isLift ? 3 : 5, dash: t.isLift ? [4, 4] : nil, outline: false)
                trackOverlays.append(line)
            }
            map.addOverlays(trackOverlays, level: .aboveLabels)
            if parent.fitTrack, !didFitTrack, !trackOverlays.isEmpty {
                didFitTrack = true
                let rect = trackOverlays.reduce(MKMapRect.null) { $0.union($1.boundingMapRect) }
                map.setVisibleMapRect(rect, edgePadding: UIEdgeInsets(top: 40, left: 30, bottom: 40, right: 30), animated: false)
            }
        }

        private func applyFocus(_ focus: MapFocus, map: MKMapView) {
            if focus.overview {
                map.setRegion(ResortGeo.overviewRegion, animated: true)
                return
            }
            var rect = MKMapRect.null
            if let key = focus.liftKey {
                for lift in parent.geo.liftsByKey[key] ?? [] {
                    rect = rect.union(MKPolyline(coordinates: lift.coords, count: lift.coords.count).boundingMapRect)
                }
            }
            if let ref = focus.pisteRef {
                for p in parent.geo.pistes where p.ref == ref {
                    rect = rect.union(MKPolyline(coordinates: p.coords, count: p.coords.count).boundingMapRect)
                }
            }
            if let c = focus.coordinate {
                let p = MKMapPoint(CLLocationCoordinate2D(latitude: c.0, longitude: c.1))
                rect = MKMapRect(x: p.x - 1500, y: p.y - 1500, width: 3000, height: 3000)
            }
            guard !rect.isNull else { return }
            let padded = rect.insetBy(dx: -max(rect.width * 0.4, 800), dy: -max(rect.height * 0.4, 800))
            map.setVisibleMapRect(padded, edgePadding: UIEdgeInsets(top: 80, left: 40, bottom: 120, right: 40), animated: true)
        }

        // MARK: Rendering

        func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            if let tiles = overlay as? MKTileOverlay {
                return MKTileOverlayRenderer(tileOverlay: tiles)
            }
            let style = styles[ObjectIdentifier(overlay)] ?? LineStyle(color: .gray, width: 2, dash: nil, outline: false)
            let renderer: MKOverlayPathRenderer
            if let multi = overlay as? MKMultiPolyline {
                renderer = MKMultiPolylineRenderer(multiPolyline: multi)
            } else if let line = overlay as? MKPolyline {
                renderer = MKPolylineRenderer(polyline: line)
            } else {
                return MKOverlayRenderer(overlay: overlay)
            }
            renderer.strokeColor = style.color
            renderer.lineWidth = style.width
            renderer.lineCap = .round
            renderer.lineJoin = .round
            renderer.lineDashPattern = style.dash
            return renderer
        }

        func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
            if let lift = annotation as? LiftAnnotation {
                let v = mapView.dequeueReusableAnnotationView(withIdentifier: LabelAnnotationView.reuseID, for: lift) as! LabelAnnotationView
                v.configure(text: lift.title ?? "", color: Theme.uiColor(lift.status))
                v.displayPriority = .defaultHigh
                return v
            }
            if let hut = annotation as? HutAnnotation {
                let v = mapView.dequeueReusableAnnotationView(withIdentifier: HutAnnotationView.reuseID, for: hut) as! HutAnnotationView
                v.configure(status: hut.status)
                v.displayPriority = .defaultLow
                return v
            }
            return nil
        }

        func mapView(_ mapView: MKMapView, didSelect annotation: MKAnnotation) {
            if let lift = annotation as? LiftAnnotation {
                parent.onSelect?(.lift(lift.key))
            } else if let hut = annotation as? HutAnnotation {
                parent.onSelect?(.hut(hut.key))
            }
            mapView.deselectAnnotation(annotation, animated: false)
        }

        // MARK: Tap auf Linien

        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

        func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
            var v: UIView? = touch.view
            while let cur = v {
                if cur is MKAnnotationView { return false }
                v = cur.superview
            }
            return true
        }

        @objc func handleTap(_ g: UITapGestureRecognizer) {
            guard let map = g.view as? MKMapView, g.state == .ended else { return }
            let pt = g.location(in: map)
            let coord = map.convert(pt, toCoordinateFrom: map)
            let mp = MKMapPoint(coord)
            // 22 Punkte Toleranz in MapPoint-Einheiten
            let tolerance = 22 * map.visibleMapRect.width / Double(max(map.bounds.width, 1))

            var bestLift: (String, Double)?
            for lift in parent.geo.lifts {
                for i in 0..<(lift.mapPoints.count - 1) {
                    let d = ResortGeo.segmentDistance(mp, lift.mapPoints[i], lift.mapPoints[i + 1])
                    if d < tolerance, bestLift == nil || d < bestLift!.1 { bestLift = (lift.key, d) }
                }
            }
            if let bestLift { parent.onSelect?(.lift(bestLift.0)); return }

            var bestPiste: (ResortGeo.Piste, Double)?
            for p in parent.geo.pistes {
                for i in 0..<(p.mapPoints.count - 1) {
                    let d = ResortGeo.segmentDistance(mp, p.mapPoints[i], p.mapPoints[i + 1])
                    if d < tolerance, bestPiste == nil || d < bestPiste!.1 { bestPiste = (p, d) }
                }
            }
            if let p = bestPiste?.0 {
                parent.onSelect?(.piste(ref: p.ref, difficulty: p.difficulty, name: p.name))
            }
        }
    }
}

// MARK: - Annotationen

final class LiftAnnotation: NSObject, MKAnnotation {
    let key: String
    let title: String?
    let status: LiveStatus
    let coordinate: CLLocationCoordinate2D
    init(key: String, title: String, status: LiveStatus, coordinate: CLLocationCoordinate2D) {
        self.key = key; self.title = title; self.status = status; self.coordinate = coordinate
    }
}

final class HutAnnotation: NSObject, MKAnnotation {
    let key: String
    let title: String?
    let status: LiveStatus
    let coordinate: CLLocationCoordinate2D
    init(key: String, title: String, status: LiveStatus, coordinate: CLLocationCoordinate2D) {
        self.key = key; self.title = title; self.status = status; self.coordinate = coordinate
    }
}

final class LabelAnnotationView: MKAnnotationView {
    static let reuseID = "label"
    private let label = UILabel()

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        label.font = .systemFont(ofSize: 11, weight: .heavy)
        label.textColor = .white
        label.textAlignment = .center
        label.layer.cornerRadius = 6
        label.layer.masksToBounds = true
        label.layer.borderColor = UIColor.white.cgColor
        label.layer.borderWidth = 1.5
        addSubview(label)
        collisionMode = .rectangle
    }

    required init?(coder: NSCoder) { fatalError() }

    func configure(text: String, color: UIColor) {
        label.text = text
        label.backgroundColor = color
        let size = label.intrinsicContentSize
        let w = max(28, size.width + 10), h: CGFloat = 20
        frame = CGRect(x: 0, y: 0, width: w, height: h)
        label.frame = bounds
        centerOffset = CGPoint(x: 0, y: -h / 2 - 2)
    }
}

final class HutAnnotationView: MKAnnotationView {
    static let reuseID = "hut"
    private let icon = UIImageView()

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 24, height: 24)
        layer.cornerRadius = 12
        layer.borderColor = UIColor.white.cgColor
        layer.borderWidth = 1.5
        icon.image = UIImage(systemName: "fork.knife")
        icon.tintColor = .white
        icon.contentMode = .scaleAspectFit
        icon.frame = bounds.insetBy(dx: 5, dy: 5)
        addSubview(icon)
        collisionMode = .circle
    }

    required init?(coder: NSCoder) { fatalError() }

    func configure(status: LiveStatus) {
        backgroundColor = status == .open ? UIColor(red: 0.55, green: 0.33, blue: 0.16, alpha: 1)
                                          : UIColor.systemGray
    }
}

/// OpenTopoMap (CC-BY-SA) – Höhenlinien und Gelände.
final class TopoTileOverlay: MKTileOverlay {
    init() {
        super.init(urlTemplate: "https://tile.opentopomap.org/{z}/{x}/{y}.png")
        maximumZ = 17
    }

    override func loadTile(at path: MKTileOverlayPath, result: @escaping (Data?, Error?) -> Void) {
        var req = URLRequest(url: url(forTilePath: path))
        req.setValue("Pistenradar/1.0 (iOS, privat)", forHTTPHeaderField: "User-Agent")
        req.cachePolicy = .returnCacheDataElseLoad
        URLSession.shared.dataTask(with: req) { data, _, error in result(data, error) }.resume()
    }
}
