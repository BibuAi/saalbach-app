import SwiftUI
import Charts
import MapKit

struct DayDetailView: View {
    let day: SkiDay
    @EnvironmentObject private var resort: ResortStore
    @State private var points: [TrackPoint] = []
    @State private var segments: [TrackSegment] = []
    @State private var showFlyover = false
    @State private var shareImage: Image?

    var body: some View {
        let st = day.stats
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ResortMapView(geo: resort.geo, snapshot: nil, style: .satellite, showClosed: true,
                              showHuts: false, showLiftLabels: false, track: trackLines, fitTrack: true,
                              onSelect: nil)
                    .frame(height: 320)
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                    .overlay(alignment: .bottomTrailing) {
                        Button {
                            showFlyover = true
                        } label: {
                            Label("3D-Flyover", systemImage: "view.3d")
                                .font(.headline)
                                .padding(.horizontal, 16).padding(.vertical, 10)
                        }
                        .buttonStyle(.plain)
                        .glassCapsule(tint: Theme.track)
                        .padding(12)
                        .disabled(points.count < 10)
                    }

                GlassGroup {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                        tile("Höhenmeter", Fmt.meters(st.descent), "arrow.down")
                        tile("Abfahrten", "\(st.runs)", "figure.skiing.downhill")
                        tile("Pisten-km", Fmt.km(st.distance), "point.topleft.down.to.point.bottomright.curvepath")
                        tile("Topspeed", Fmt.kmh(st.maxSpeed), "gauge.with.dots.needle.67percent")
                        tile("Liftfahrten", "\(st.liftRides)", "cablecar.fill")
                        tile("Skizeit", Fmt.duration(st.skiTime), "timer")
                        tile("Höchster Punkt", Fmt.meters(st.topAltitude), "mountain.2.fill")
                        tile("Gesamtzeit", Fmt.duration(st.totalTime), "clock")
                    }
                }

                if points.count > 10 {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionHeader(title: "Höhenprofil")
                        Card { AltitudeChart(points: points, segments: segments).frame(height: 180) }
                    }
                }

                if !day.liftCounts.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionHeader(title: "Lifte")
                        Card(padding: 12) {
                            VStack(spacing: 8) {
                                ForEach(day.liftCounts) { lc in
                                    HStack {
                                        LiftCodeBadge(code: lc.key.count <= 4 ? lc.key : "•",
                                                      status: resort.snapshot?.liftStatus(key: lc.key) ?? .unknown)
                                        Text(lc.name)
                                        Spacer()
                                        Text("\(lc.count)×").font(.headline.monospacedDigit())
                                    }
                                }
                            }
                        }
                    }
                }

                let rideSegs = segments.filter { $0.kind != .other }
                if !rideSegs.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionHeader(title: "Ablauf", trailing: "\(rideSegs.count) Abschnitte")
                        Card(padding: 8) {
                            LazyVStack(spacing: 0) {
                                ForEach(rideSegs) { SegmentRow(segment: $0).padding(8) }
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .alpineBackground()
        .navigationTitle(day.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                if let shareImage {
                    ShareLink(item: shareImage, preview: SharePreview("Mein Skitag", image: shareImage)) {
                        Image(systemName: "square.and.arrow.up")
                    }
                }
            }
        }
        .task {
            points = day.points
            segments = day.segments
            renderShareCard()
        }
        .onAppear {
            if UserDefaults.standard.bool(forKey: "openFlyover") {
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { showFlyover = true }
            }
        }
        .fullScreenCover(isPresented: $showFlyover) {
            FlyoverView(points: points, segments: segments, title: day.title)
        }
    }

    private var trackLines: [TrackLine] {
        guard !points.isEmpty else { return [] }
        if segments.isEmpty { return [TrackLine(coordinates: points.map(\.coordinate), isLift: false)] }
        return segments.map { seg in
            TrackLine(coordinates: points[seg.startIndex...min(seg.endIndex, points.count - 1)].map(\.coordinate),
                      isLift: seg.kind == .lift)
        }
    }

    private func tile(_ title: String, _ value: String, _ icon: String) -> some View {
        Card(padding: 14) { Metric(title: title, value: value, icon: icon) }
    }

    @MainActor
    private func renderShareCard() {
        let card = ShareCardView(day: day, points: points.map(\.coordinate))
        let renderer = ImageRenderer(content: card)
        renderer.scale = 3
        if let ui = renderer.uiImage { shareImage = Image(uiImage: ui) }
    }
}

struct AltitudeChart: View {
    let points: [TrackPoint]
    let segments: [TrackSegment]

    private struct Sample: Identifiable {
        let id: Int
        let date: Date
        let alt: Double
        let isLift: Bool
    }

    private var samples: [Sample] {
        let step = max(1, points.count / 300)
        let liftRanges = segments.filter { $0.kind == .lift }.map { $0.startIndex...$0.endIndex }
        return stride(from: 0, to: points.count, by: step).map { i in
            Sample(id: i, date: points[i].date, alt: points[i].alt, isLift: liftRanges.contains { $0.contains(i) })
        }
    }

    var body: some View {
        let data = samples
        let minAlt = (data.map(\.alt).min() ?? 0) - 50
        let maxAlt = (data.map(\.alt).max() ?? 0) + 50
        Chart(data) { s in
            AreaMark(x: .value("Zeit", s.date), yStart: .value("min", minAlt), yEnd: .value("Höhe", s.alt))
                .foregroundStyle(LinearGradient(colors: [Theme.accent.opacity(0.5), Theme.accent.opacity(0.02)],
                                                startPoint: .top, endPoint: .bottom))
                .interpolationMethod(.monotone)
            LineMark(x: .value("Zeit", s.date), y: .value("Höhe", s.alt))
                .foregroundStyle(Theme.track)
                .lineStyle(StrokeStyle(lineWidth: 2))
                .interpolationMethod(.monotone)
        }
        .chartYScale(domain: minAlt...maxAlt)
        .chartXAxis {
            AxisMarks(values: .stride(by: .hour)) { _ in
                AxisGridLine().foregroundStyle(.white.opacity(0.1))
                AxisValueLabel(format: .dateTime.hour())
            }
        }
        .chartYAxis {
            AxisMarks(position: .trailing) { v in
                AxisGridLine().foregroundStyle(.white.opacity(0.1))
                AxisValueLabel { if let d = v.as(Double.self) { Text("\(Int(d)) m") } }
            }
        }
    }
}

/// Teilbare Karte im Story-Format.
struct ShareCardView: View {
    let day: SkiDay
    let points: [CLLocationCoordinate2D]

    var body: some View {
        let st = day.stats
        ZStack {
            LinearGradient(colors: [Color(red: 0.02, green: 0.06, blue: 0.2), Color(red: 0.1, green: 0.3, blue: 0.6),
                                    Color(red: 0.3, green: 0.12, blue: 0.45)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            VStack(alignment: .leading, spacing: 18) {
                Text("SAALBACH HINTERGLEMM").font(.system(size: 13, weight: .heavy)).tracking(3)
                    .foregroundStyle(.white.opacity(0.7))
                Text(day.title).font(.system(size: 26, weight: .bold, design: .rounded)).foregroundStyle(.white)
                TrackGlyph(points: points)
                    .stroke(LinearGradient(colors: [Color.orange, Color.cyan], startPoint: .top, endPoint: .bottom),
                            style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                    .shadow(color: .cyan.opacity(0.7), radius: 8)
                    .frame(height: 220)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(Int(st.descent))").font(.system(size: 64, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                    Text("Höhenmeter").font(.title3.weight(.semibold)).foregroundStyle(.white.opacity(0.7))
                }
                HStack(spacing: 22) {
                    shareStat("\(st.runs)", "Abfahrten")
                    shareStat(String(format: "%.1f", st.distance / 1000), "Pisten-km")
                    shareStat(String(format: "%.0f", st.maxSpeed * 3.6), "km/h Top")
                }
                Spacer(minLength: 0)
                Text("Pistenradar").font(.footnote.weight(.bold)).foregroundStyle(.white.opacity(0.5))
            }
            .padding(28)
        }
        .frame(width: 360, height: 640)
    }

    private func shareStat(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(v).font(.system(size: 28, weight: .bold, design: .rounded)).foregroundStyle(.white)
            Text(l).font(.caption.weight(.semibold)).foregroundStyle(.white.opacity(0.65))
        }
    }
}
