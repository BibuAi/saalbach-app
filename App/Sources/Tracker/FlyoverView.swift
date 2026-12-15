import SwiftUI
import MapKit

/// 3D-Wiederholung des Skitags: Kamera fliegt über echtes Satelliten-Gelände den Track entlang.
struct FlyoverView: View {
    let points: [TrackPoint]
    let segments: [TrackSegment]
    let title: String
    @Environment(\.dismiss) private var dismiss
    @State private var progress: Double = 0
    @State private var playing = true
    @State private var speed: Double = 1
    @State private var scrubbing = false

    private let tick = Timer.publish(every: 1.0 / 30.0, on: .main, in: .common).autoconnect()
    /// Gesamtdauer der Wiedergabe bei 1x (s)
    private var baseDuration: Double { min(90, max(25, Double(points.count) / 60)) }

    private var index: Int {
        guard !points.isEmpty else { return 0 }
        return min(points.count - 1, Int(progress * Double(points.count - 1)))
    }

    var body: some View {
        ZStack {
            FlyoverMapView(points: points, segments: segments, progress: progress)
                .ignoresSafeArea()
            VStack {
                topBar
                Spacer()
                hud
            }
            .padding(16)
        }
        .preferredColorScheme(.dark)
        .onReceive(tick) { _ in
            guard playing, !scrubbing, !points.isEmpty else { return }
            progress += speed / (baseDuration * 30)
            if progress >= 1 { progress = 1; playing = false }
        }
        .statusBarHidden()
    }

    private var topBar: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text("3D-FLYOVER").font(.caption.weight(.heavy)).tracking(2).foregroundStyle(.secondary)
                Text(title).font(.headline)
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .glassCard(cornerRadius: 18)
            Spacer()
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.headline).frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .glassCircle()
        }
    }

    private var hud: some View {
        let p = points.isEmpty ? nil : points[index]
        let seg = segments.first { $0.startIndex <= index && index <= $0.endIndex }
        return VStack(spacing: 14) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(seg?.kind == .lift ? (seg?.liftName ?? "Lift") : "Abfahrt")
                        .font(.caption.weight(.heavy)).tracking(1.5).foregroundStyle(.secondary)
                    GlowNumber(text: String(format: "%.0f", max(0, p?.spd ?? 0) * 3.6), size: 56,
                               colors: [.white, seg?.kind == .lift ? Theme.accent : Theme.track])
                    Text("km/h").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 6) {
                    Metric(title: "Höhe", value: p.map { Fmt.meters($0.alt) } ?? "–")
                    Metric(title: "Uhrzeit", value: p.map { $0.date.formatted(date: .omitted, time: .shortened) } ?? "–")
                }
                .frame(width: 120)
            }
            Slider(value: $progress, in: 0...1, onEditingChanged: { editing in scrubbing = editing })
                .tint(Theme.track)
            GlassGroup {
                HStack(spacing: 12) {
                    Button {
                        if progress >= 1 { progress = 0 }
                        playing.toggle()
                    } label: {
                        Image(systemName: playing ? "pause.fill" : "play.fill")
                            .font(.title2).frame(width: 54, height: 54)
                    }
                    .buttonStyle(.plain)
                    .glassCircle(tint: Theme.track)
                    ForEach([1.0, 2.0, 4.0], id: \.self) { s in
                        Button { speed = s } label: {
                            Text("\(Int(s))×").font(.headline.monospacedDigit())
                                .frame(width: 54, height: 40)
                        }
                        .buttonStyle(.plain)
                        .glassCapsule(tint: speed == s ? Theme.accent : nil)
                    }
                    Spacer()
                }
            }
        }
        .padding(18)
        .glassCard(cornerRadius: 30)
    }
}

struct FlyoverMapView: UIViewRepresentable {
    let points: [TrackPoint]
    let segments: [TrackSegment]
    let progress: Double

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        map.delegate = context.coordinator
        let cfg = MKHybridMapConfiguration(elevationStyle: .realistic)
        cfg.pointOfInterestFilter = .excludingAll
        map.preferredConfiguration = cfg
        map.showsCompass = false
        map.isUserInteractionEnabled = false
        let coords = points.map(\.coordinate)
        if coords.count > 1 {
            let line = MKPolyline(coordinates: coords, count: coords.count)
            map.addOverlay(line, level: .aboveLabels)
        }
        map.addAnnotation(context.coordinator.marker)
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        guard points.count > 1 else { return }
        let f = progress * Double(points.count - 1)
        let i = min(points.count - 2, Int(f))
        let t = f - Double(i)
        let a = points[i], b = points[i + 1]
        let center = CLLocationCoordinate2D(latitude: a.lat + (b.lat - a.lat) * t, longitude: a.lon + (b.lon - a.lon) * t)
        context.coordinator.marker.coordinate = center

        // Blickrichtung: Peilung zu einem Punkt ~20 Samples voraus, geglättet
        let ahead = points[min(points.count - 1, i + 20)]
        let target = bearing(from: center, to: ahead.coordinate)
        let c = context.coordinator
        var delta = target - c.heading
        while delta > 180 { delta -= 360 }
        while delta < -180 { delta += 360 }
        if c.firstFrame { c.heading = target; c.firstFrame = false } else { c.heading += delta * 0.06 }
        let camera = MKMapCamera(lookingAtCenter: center, fromDistance: 1400, pitch: 68, heading: c.heading)
        map.setCamera(camera, animated: false)
    }

    private func bearing(from a: CLLocationCoordinate2D, to b: CLLocationCoordinate2D) -> Double {
        let la1 = a.latitude * .pi / 180, la2 = b.latitude * .pi / 180
        let dLon = (b.longitude - a.longitude) * .pi / 180
        let y = sin(dLon) * cos(la2)
        let x = cos(la1) * sin(la2) - sin(la1) * cos(la2) * cos(dLon)
        return (atan2(y, x) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
    }

    final class Coordinator: NSObject, MKMapViewDelegate {
        let marker = MKPointAnnotation()
        var heading: Double = 0
        var firstFrame = true

        func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            guard let line = overlay as? MKPolyline else { return MKOverlayRenderer(overlay: overlay) }
            let r = MKPolylineRenderer(polyline: line)
            r.strokeColor = UIColor(Theme.track)
            r.lineWidth = 5
            r.lineCap = .round
            r.lineJoin = .round
            return r
        }

        func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
            let v = mapView.dequeueReusableAnnotationView(withIdentifier: "dot") ?? MKAnnotationView(annotation: annotation, reuseIdentifier: "dot")
            v.annotation = annotation
            v.frame = CGRect(x: 0, y: 0, width: 22, height: 22)
            v.backgroundColor = .white
            v.layer.cornerRadius = 11
            v.layer.borderColor = UIColor(Theme.track).cgColor
            v.layer.borderWidth = 5
            v.layer.shadowColor = UIColor(Theme.track).cgColor
            v.layer.shadowRadius = 10
            v.layer.shadowOpacity = 1
            v.layer.shadowOffset = .zero
            return v
        }
    }
}
