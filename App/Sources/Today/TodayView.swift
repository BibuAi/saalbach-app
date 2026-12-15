import SwiftUI
import SwiftData

struct TodayView: View {
    @EnvironmentObject private var resort: ResortStore
    @EnvironmentObject private var weather: WeatherStore
    @EnvironmentObject private var tracker: TrackingManager
    @EnvironmentObject private var appState: AppState
    @AppStorage("favoriteLifts") private var favoritesRaw = ""
    @Query(sort: \SkiDay.start, order: .reverse) private var days: [SkiDay]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    heroCard
                    weatherSection
                    trackerCard
                    favoritesSection
                    webcamSection
                    footer
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 30)
            }
            .scrollIndicators(.hidden)
            .alpineBackground()
            .refreshable {
                await resort.refresh()
                await weather.refresh()
            }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    // MARK: Kopf

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(Date().formatted(.dateTime.weekday(.wide).day().month(.wide)).uppercased())
                    .font(.caption.weight(.heavy)).tracking(1.5)
                    .foregroundStyle(.white.opacity(0.6))
                Text("Saalbach")
                    .font(.system(size: 38, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                Text("Hinterglemm · Leogang · Fieberbrunn")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.white.opacity(0.7))
            }
            Spacer()
            if resort.isLoading {
                ProgressView().tint(.white)
            }
        }
        .padding(.top, 12)
    }

    // MARK: Hero

    private var heroCard: some View {
        let snap = resort.snapshot
        let liftRatio = snap.map { Double($0.openLifts) / Double(max(1, $0.lifts.count)) } ?? 0
        let slopeRatio = snap.map { $0.openSlopeKm / max(1, $0.totalSlopeKm) } ?? 0
        return Card(padding: 20) {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Label(snap == nil ? "Lade Live-Status…" : "Live-Status", systemImage: "dot.radiowaves.left.and.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.open)
                        .symbolEffect(.variableColor.iterative, isActive: resort.isLoading)
                    Spacer()
                    if let s = snap {
                        Text("aktualisiert \(Fmt.relative(s.fetchedAt))")
                            .font(.caption2).foregroundStyle(.secondary)
                    }
                }
                HStack(spacing: 18) {
                    ringStat(value: liftRatio, color: Theme.open,
                             big: snap.map { "\($0.openLifts)" } ?? "–",
                             small: snap.map { "von \($0.lifts.count) Liften" } ?? "Lifte",
                             icon: "cablecar.fill")
                    ringStat(value: slopeRatio, color: Theme.accent,
                             big: snap.map { String(format: "%.0f", $0.openSlopeKm) } ?? "–",
                             small: "km Pisten offen", icon: "figure.skiing.downhill")
                }
                if let s = snap {
                    HStack(spacing: 10) {
                        miniTag("\(s.openSlopes.count) Pisten", "flag.checkered")
                        miniTag("\(s.openHuts) Hütten", "fork.knife")
                        miniTag("\(s.webcams.count) Cams", "video.fill")
                    }
                }
                if let err = resort.lastError, snap == nil {
                    Text(err).font(.footnote).foregroundStyle(Theme.closed)
                }
            }
        }
        .tilt3D(strength: 6)
        .onTapGesture { appState.tab = .lifts }
    }

    private func ringStat(value: Double, color: Color, big: String, small: String, icon: String) -> some View {
        HStack(spacing: 12) {
            ZStack {
                ProgressRing(value: value, color: color, lineWidth: 8)
                Image(systemName: icon).font(.title3).foregroundStyle(color)
            }
            .frame(width: 58, height: 58)
            VStack(alignment: .leading, spacing: 0) {
                GlowNumber(text: big, size: 34)
                Text(small).font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func miniTag(_ text: String, _ icon: String) -> some View {
        Label(text, systemImage: icon)
            .font(.caption.weight(.semibold))
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 10).padding(.vertical, 6)
            .glassCapsule(interactive: false)
    }

    // MARK: Wetter

    private var weatherSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Wetter & Schnee", trailing: "Open-Meteo")
            if weather.points.isEmpty {
                Card { HStack { ProgressView(); Text(weather.lastError ?? "Lade Wetter…").foregroundStyle(.secondary) } }
            } else {
                GlassGroup {
                    HStack(spacing: 12) {
                        ForEach(weather.points) { p in weatherTile(p) }
                    }
                }
                if let berg = weather.points.last {
                    forecastStrip(berg)
                }
            }
        }
    }

    private func weatherTile(_ p: WeatherPoint) -> some View {
        Card(padding: 14) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(p.name).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    Spacer()
                    Text("\(p.elevation) m").font(.caption2).foregroundStyle(.tertiary)
                }
                HStack(alignment: .center, spacing: 8) {
                    Image(systemName: WeatherCode.symbol(p.current.code, isDay: p.current.isDay))
                        .symbolRenderingMode(.multicolor)
                        .font(.system(size: 30))
                    GlowNumber(text: Fmt.temp(p.current.temperature), size: 32)
                }
                Text(WeatherCode.text(p.current.code)).font(.caption).lineLimit(1)
                VStack(alignment: .leading, spacing: 3) {
                    Label("\(Int(p.current.wind)) km/h · Böen \(Int(p.current.gusts))", systemImage: "wind")
                    Label(String(format: "%.0f cm Neuschnee (24 h)", p.snowLast24h), systemImage: "snowflake")
                    if let f = p.freezingLevel {
                        Label("0°-Grenze \(f) m", systemImage: "thermometer.snowflake")
                    }
                }
                .font(.caption2)
                .foregroundStyle(.secondary)
                .labelStyle(.titleAndIcon)
            }
        }
    }

    private func forecastStrip(_ p: WeatherPoint) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 10) {
                ForEach(p.days) { d in
                    VStack(spacing: 6) {
                        Text(Calendar.current.isDateInToday(d.date) ? "Heute" : d.date.formatted(.dateTime.weekday(.abbreviated)))
                            .font(.caption.weight(.semibold))
                        Image(systemName: WeatherCode.symbol(d.code))
                            .symbolRenderingMode(.multicolor)
                            .font(.title2)
                            .frame(height: 28)
                        Text("\(Int(d.tMax.rounded()))° / \(Int(d.tMin.rounded()))°")
                            .font(.caption2.monospacedDigit())
                        if d.snowfall >= 0.5 {
                            Text(String(format: "%.0f cm", d.snowfall))
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Theme.accent)
                        } else {
                            Text(String(format: "☀︎ %.0f h", d.sunshineHours))
                                .font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .frame(width: 66)
                    .padding(.vertical, 12)
                    .glassCard(cornerRadius: 20)
                }
            }
            .padding(.vertical, 2)
        }
        .scrollIndicators(.hidden)
    }

    // MARK: Tracker

    private var trackerCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Dein Skitag")
            Card(padding: 18, tint: tracker.state == .recording ? Theme.track : nil) {
                if tracker.state == .idle {
                    VStack(alignment: .leading, spacing: 12) {
                        if let last = days.first {
                            Text("Zuletzt: \(last.title)").font(.caption).foregroundStyle(.secondary)
                            HStack {
                                Metric(title: "Abfahrten", value: "\(last.stats.runs)")
                                Metric(title: "Höhenmeter", value: Fmt.meters(last.stats.descent))
                                Metric(title: "Top", value: Fmt.kmh(last.stats.maxSpeed))
                            }
                        } else {
                            Text("Zeichne deinen Tag auf: Abfahrten, Höhenmeter, Liftfahrten, Topspeed und eine 3D-Wiederholung.")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                        Button {
                            tracker.start()
                            appState.tab = .tracker
                        } label: {
                            Label("Skitag starten", systemImage: "play.fill")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 6)
                        }
                        .prominentGlassButton()
                        .tint(Theme.track)
                    }
                } else {
                    let st = tracker.analysis?.stats ?? DayStats()
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Image(systemName: "record.circle")
                                .foregroundStyle(Theme.closed)
                                .symbolEffect(.pulse, isActive: tracker.state == .recording)
                            Text(tracker.state == .recording ? "Aufzeichnung läuft" : "Pausiert")
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                            Text(Fmt.kmh(tracker.currentSpeed)).font(.headline.monospacedDigit())
                        }
                        HStack {
                            Metric(title: "Abfahrten", value: "\(st.runs)")
                            Metric(title: "Höhenmeter", value: Fmt.meters(st.descent))
                            Metric(title: "Strecke", value: Fmt.km(st.distance))
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { appState.tab = .tracker }
                }
            }
        }
    }

    // MARK: Favoriten

    @ViewBuilder
    private var favoritesSection: some View {
        let favs = favoritesRaw.split(separator: ",").map(String.init)
        if let snap = resort.snapshot, !favs.isEmpty {
            let lifts = favs.compactMap { snap.liftsByKey[$0] }
            if !lifts.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeader(title: "Meine Lifte")
                    Card(padding: 8) {
                        VStack(spacing: 0) {
                            ForEach(lifts) { lift in
                                NavigationLink {
                                    LiftDetailView(lift: lift)
                                } label: {
                                    LiftRow(lift: lift).padding(8)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: Webcams

    @ViewBuilder
    private var webcamSection: some View {
        if let cams = resort.snapshot?.webcams, !cams.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    SectionHeader(title: "Webcams")
                    Spacer()
                    NavigationLink("Alle") { WebcamsView() }
                        .font(.footnote.weight(.semibold))
                }
                ScrollView(.horizontal) {
                    HStack(spacing: 12) {
                        ForEach(cams.prefix(8)) { cam in
                            NavigationLink { WebcamDetailView(cam: cam) } label: { WebcamTile(cam: cam, width: 240) }
                                .buttonStyle(.plain)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.viewAligned)
                .scrollIndicators(.hidden)
            }
        }
    }

    private var footer: some View {
        Text("Inoffizielle App. Live-Status: Intermaps · Karte: © OpenStreetMap-Mitwirkende · Wetter: Open-Meteo")
            .font(.caption2)
            .foregroundStyle(.white.opacity(0.45))
            .frame(maxWidth: .infinity)
            .multilineTextAlignment(.center)
            .padding(.top, 8)
    }
}
