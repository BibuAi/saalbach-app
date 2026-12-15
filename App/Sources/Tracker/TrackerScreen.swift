import SwiftUI
import UIKit
import SwiftData
import CoreLocation

struct TrackerScreen: View {
    @EnvironmentObject private var tracker: TrackingManager
    @Environment(\.modelContext) private var context
    @Query(sort: \SkiDay.start, order: .reverse) private var days: [SkiDay]
    @State private var confirmStop = false
    @State private var savedDay: SkiDay?
    @State private var now = Date()
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    liveHUD
                    controls
                    if tracker.authorization == .denied || tracker.authorization == .restricted {
                        permissionHint
                    }
                    if tracker.state != .idle, let a = tracker.analysis, !a.segments.isEmpty {
                        currentSegments(a)
                    }
                    seasonSection
                    historySection
                }
                .padding(16)
                .padding(.bottom, 30)
            }
            .scrollIndicators(.hidden)
            .alpineBackground()
            .navigationTitle("Tracker")
            .navigationDestination(item: $savedDay) { DayDetailView(day: $0) }
            .confirmationDialog("Skitag beenden?", isPresented: $confirmStop, titleVisibility: .visible) {
                Button("Beenden & speichern") { savedDay = tracker.stop(context: context) }
                Button("Verwerfen", role: .destructive) { tracker.discard() }
                Button("Weiter aufzeichnen", role: .cancel) {}
            }
            .onReceive(tick) { now = $0 }
            .task {
                // Startparameter `-openLatestDay YES` (für Screenshots)
                if UserDefaults.standard.bool(forKey: "openLatestDay") {
                    try? await Task.sleep(for: .milliseconds(600))
                    savedDay = days.first
                }
            }
        }
    }

    // MARK: Live

    private var liveHUD: some View {
        let st = tracker.analysis?.stats ?? DayStats()
        return Card(padding: 20, tint: tracker.state == .recording ? Theme.track.opacity(0.6) : nil) {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    statusChip
                    Spacer()
                    if let start = tracker.startDate {
                        Text(Fmt.clock(now.timeIntervalSince(start)))
                            .font(.system(.title3, design: .monospaced).weight(.semibold))
                            .contentTransition(.numericText())
                    }
                }
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("SPEED").font(.caption2.weight(.heavy)).tracking(2).foregroundStyle(.secondary)
                        GlowNumber(text: String(format: "%.0f", tracker.state == .recording ? tracker.currentSpeed * 3.6 : 0),
                                   size: 84, colors: [.white, Theme.track])
                    }
                    Text("km/h").font(.title3.weight(.semibold)).foregroundStyle(.secondary).padding(.bottom, 16)
                    Spacer()
                    VStack(alignment: .trailing, spacing: 6) {
                        Metric(title: "Top", value: Fmt.kmh(st.maxSpeed))
                        if let alt = tracker.currentAltitude {
                            Metric(title: "Höhe", value: Fmt.meters(alt))
                        }
                    }
                    .frame(width: 110)
                }
                if let lift = tracker.currentLiftName {
                    Label("Im Lift: \(lift)", systemImage: "cablecar.fill")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .glassCapsule(tint: Theme.accent, interactive: false)
                        .transition(.scale.combined(with: .opacity))
                }
                Divider().overlay(.white.opacity(0.2))
                HStack {
                    Metric(title: "Abfahrten", value: "\(st.runs)", icon: "arrow.down.right")
                    Metric(title: "Höhenmeter", value: Fmt.meters(st.descent), icon: "arrow.down")
                    Metric(title: "Pisten-km", value: Fmt.km(st.distance), icon: "point.topleft.down.to.point.bottomright.curvepath")
                }
                HStack {
                    Metric(title: "Liftfahrten", value: "\(st.liftRides)", icon: "cablecar")
                    Metric(title: "Skizeit", value: Fmt.duration(st.skiTime), icon: "timer")
                    Metric(title: "Ø Abfahrt", value: Fmt.kmh(st.avgRunSpeed), icon: "speedometer")
                }
            }
        }
        .animation(.snappy, value: tracker.currentLiftName)
    }

    private var statusChip: some View {
        let (text, color): (String, Color) = {
            switch tracker.state {
            case .idle: return ("Bereit", .secondary)
            case .recording: return ("Aufnahme", Theme.closed)
            case .paused: return ("Pausiert", .orange)
            }
        }()
        return HStack(spacing: 6) {
            Circle().fill(color).frame(width: 8, height: 8)
                .shadow(color: color, radius: tracker.state == .recording ? 6 : 0)
            Text(text.uppercased()).font(.caption.weight(.heavy)).tracking(1.5)
        }
        .padding(.horizontal, 10).padding(.vertical, 6)
        .glassCapsule(interactive: false)
    }

    private var controls: some View {
        GlassGroup(spacing: 20) {
            HStack(spacing: 14) {
                switch tracker.state {
                case .idle:
                    Button {
                        tracker.start()
                    } label: {
                        Label("Skitag starten", systemImage: "play.fill")
                            .font(.title3.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                    }
                    .prominentGlassButton()
                    .tint(Theme.track)
                case .recording:
                    Button { tracker.pause() } label: {
                        Label("Pause", systemImage: "pause.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .glassButton()
                    Button { confirmStop = true } label: {
                        Label("Beenden", systemImage: "stop.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .prominentGlassButton()
                    .tint(Theme.closed)
                case .paused:
                    Button { tracker.start() } label: {
                        Label("Weiter", systemImage: "play.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .prominentGlassButton()
                    .tint(Theme.track)
                    Button { confirmStop = true } label: {
                        Label("Beenden", systemImage: "stop.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .glassButton()
                }
            }
        }
        .sensoryFeedback(.impact(weight: .heavy), trigger: tracker.state)
    }

    private var permissionHint: some View {
        Card(tint: Theme.closed) {
            VStack(alignment: .leading, spacing: 8) {
                Label("Standort ist deaktiviert", systemImage: "location.slash.fill").font(.headline)
                Text("Erlaube den Standortzugriff in den Einstellungen, damit der Tracker funktioniert.")
                    .font(.subheadline).foregroundStyle(.secondary)
                Button("Einstellungen öffnen") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                }
                .glassButton()
            }
        }
    }

    private func currentSegments(_ a: TrackAnalysis) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Heute bisher")
            Card(padding: 8) {
                VStack(spacing: 0) {
                    ForEach(a.segments.filter { $0.kind != .other }.reversed().prefix(8)) { seg in
                        SegmentRow(segment: seg).padding(8)
                    }
                }
            }
        }
    }

    // MARK: Saison & Verlauf

    @ViewBuilder
    private var seasonSection: some View {
        if !days.isEmpty {
            let season = seasonDays
            let runs = season.reduce(0) { $0 + $1.stats.runs }
            let descent = season.reduce(0.0) { $0 + $1.stats.descent }
            let dist = season.reduce(0.0) { $0 + $1.stats.distance }
            let top = season.map { $0.stats.maxSpeed }.max() ?? 0
            VStack(alignment: .leading, spacing: 10) {
                SectionHeader(title: "Saison \(seasonLabel)")
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(alignment: .firstTextBaseline) {
                            GlowNumber(text: descent >= 10_000 ? String(format: "%.1fk", descent / 1000) : "\(Int(descent))", size: 46)
                            Text("Höhenmeter").foregroundStyle(.secondary)
                        }
                        HStack {
                            Metric(title: "Skitage", value: "\(season.count)")
                            Metric(title: "Abfahrten", value: "\(runs)")
                            Metric(title: "Pisten-km", value: String(format: "%.0f", dist / 1000))
                            Metric(title: "Top", value: Fmt.kmh(top))
                        }
                    }
                }
                .tilt3D(strength: 5)
            }
        }
    }

    private var seasonStart: Date {
        let cal = Calendar.current
        let now = Date()
        let year = cal.component(.year, from: now) - (cal.component(.month, from: now) < 8 ? 1 : 0)
        return cal.date(from: DateComponents(year: year, month: 8, day: 1)) ?? now
    }

    private var seasonDays: [SkiDay] { days.filter { $0.start >= seasonStart } }

    private var seasonLabel: String {
        let y = Calendar.current.component(.year, from: seasonStart) % 100
        return "\(y)/\(y + 1)"
    }

    @ViewBuilder
    private var historySection: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Skitage", trailing: days.isEmpty ? nil : "\(days.count)")
            if days.isEmpty {
                Card {
                    Label("Noch keine Skitage gespeichert. Starte den Tracker auf der Piste – er läuft auch mit gesperrtem Bildschirm weiter.",
                          systemImage: "sparkles")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
            } else {
                ForEach(days) { day in
                    NavigationLink { DayDetailView(day: day) } label: { DayRow(day: day) }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button("Löschen", systemImage: "trash", role: .destructive) {
                                context.delete(day)
                                try? context.save()
                            }
                        }
                }
            }
        }
    }
}

struct DayRow: View {
    let day: SkiDay
    var body: some View {
        let st = day.stats
        Card(padding: 14) {
            HStack(spacing: 14) {
                TrackGlyph(points: day.points.map(\.coordinate))
                    .stroke(LinearGradient(colors: [Theme.track, Theme.accent], startPoint: .top, endPoint: .bottom),
                            style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                    .frame(width: 54, height: 54)
                    .padding(6)
                    .background(.black.opacity(0.25), in: RoundedRectangle(cornerRadius: 14))
                VStack(alignment: .leading, spacing: 4) {
                    Text(day.title).font(.headline)
                    Text("\(st.runs) Abfahrten · \(Fmt.meters(st.descent)) · \(Fmt.km(st.distance))")
                        .font(.caption).foregroundStyle(.secondary)
                    Text("Top \(Fmt.kmh(st.maxSpeed)) · \(st.liftRides) Lifte")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(.tertiary)
            }
        }
    }
}

struct SegmentRow: View {
    let segment: TrackSegment
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: segment.kind == .lift ? "cablecar.fill" : "figure.skiing.downhill")
                .frame(width: 34, height: 34)
                .background((segment.kind == .lift ? Theme.accent : Theme.track).opacity(0.2), in: RoundedRectangle(cornerRadius: 9))
                .foregroundStyle(segment.kind == .lift ? Theme.accent : Theme.track)
            VStack(alignment: .leading, spacing: 2) {
                Text(segment.kind == .lift ? (segment.liftName ?? "Lift") : "Abfahrt")
                    .font(.subheadline.weight(.semibold))
                Text(segment.start.formatted(date: .omitted, time: .shortened) + " · " + Fmt.duration(segment.duration))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                if segment.kind == .lift {
                    Text("↑ \(Fmt.meters(segment.verticalUp))").font(.caption.monospacedDigit())
                } else {
                    Text("↓ \(Fmt.meters(segment.verticalDown))").font(.caption.monospacedDigit())
                    Text("\(Fmt.km(segment.distance, digits: 2)) · \(Fmt.kmh(segment.maxSpeed))")
                        .font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
        }
    }
}

/// Track als normierte Form (für Vorschaubilder und Share-Karte).
struct TrackGlyph: Shape {
    let points: [CLLocationCoordinate2D]

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard points.count > 1 else { return path }
        let step = max(1, points.count / 400)
        let pts = stride(from: 0, to: points.count, by: step).map { points[$0] }
        let lats = pts.map(\.latitude), lons = pts.map(\.longitude)
        guard let minLat = lats.min(), let maxLat = lats.max(), let minLon = lons.min(), let maxLon = lons.max() else { return path }
        let k = cos(((minLat + maxLat) / 2) * .pi / 180)
        let w = max((maxLon - minLon) * k, 1e-6), h = max(maxLat - minLat, 1e-6)
        let scale = min(rect.width / w, rect.height / h)
        let ox = rect.midX - w * scale / 2, oy = rect.midY - h * scale / 2
        for (i, p) in pts.enumerated() {
            let x = ox + (p.longitude - minLon) * k * scale
            let y = oy + (maxLat - p.latitude) * scale
            if i == 0 { path.move(to: CGPoint(x: x, y: y)) } else { path.addLine(to: CGPoint(x: x, y: y)) }
        }
        return path
    }
}
