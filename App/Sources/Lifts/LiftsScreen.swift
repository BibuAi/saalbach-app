import SwiftUI
import SwiftData

struct LiftsScreen: View {
    enum Mode: String, CaseIterable, Identifiable {
        case lifts = "Lifte", slopes = "Pisten", huts = "Hütten"
        var id: String { rawValue }
    }

    @EnvironmentObject private var resort: ResortStore
    @State private var mode: Mode = .lifts
    @State private var search = ""
    @State private var onlyOpen = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("Ansicht", selection: $mode) {
                        ForEach(Mode.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                }
                if let snap = resort.snapshot {
                    switch mode {
                    case .lifts: liftSections(snap)
                    case .slopes: slopeSections(snap)
                    case .huts: hutSection(snap)
                    }
                } else {
                    Section {
                        HStack { ProgressView(); Text("Lade Live-Daten…") }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .alpineBackground()
            .navigationTitle(mode.rawValue)
            .searchable(text: $search, prompt: "Suchen")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(.snappy) { onlyOpen.toggle() }
                    } label: {
                        Image(systemName: onlyOpen ? "checkmark.circle.fill" : "line.3.horizontal.decrease.circle")
                    }
                    .accessibilityLabel(onlyOpen ? "Alle zeigen" : "Nur geöffnete")
                }
            }
            .refreshable { await resort.refresh() }
        }
    }

    private func matches(_ text: String) -> Bool {
        search.isEmpty || text.localizedCaseInsensitiveContains(search)
    }

    @ViewBuilder
    private func liftSections(_ snap: LiveSnapshot) -> some View {
        let lifts = snap.lifts.filter { matches($0.displayTitle) && (!onlyOpen || $0.status == .open) }
        let grouped = Dictionary(grouping: lifts, by: \.sector)
        ForEach(Sector.allCases) { sector in
            if let items = grouped[sector], !items.isEmpty {
                Section {
                    ForEach(items.sorted { sortKey($0) < sortKey($1) }) { lift in
                        NavigationLink { LiftDetailView(lift: lift) } label: { LiftRow(lift: lift) }
                            .listRowBackground(Color.white.opacity(0.06))
                    }
                } header: {
                    HStack {
                        Text(sector.name)
                        Spacer()
                        Text("\(items.filter { $0.status == .open }.count)/\(items.count)")
                    }
                }
            }
        }
    }

    private func sortKey(_ l: LiveLift) -> String {
        guard let c = l.code else { return "Z" + l.name }
        let digits = c.dropFirst().filter(\.isNumber)
        return "\(c.prefix(1))\(String(repeating: "0", count: max(0, 3 - digits.count)))\(c.dropFirst())"
    }

    @ViewBuilder
    private func slopeSections(_ snap: LiveSnapshot) -> some View {
        let slopes = snap.slopes.filter { matches($0.title) && (!onlyOpen || $0.status == .open) }
        ForEach([Difficulty.easy, .intermediate, .advanced, .freeride, .unknown], id: \.self) { diff in
            let items = slopes.filter { $0.difficulty == diff }
            if !items.isEmpty {
                Section {
                    ForEach(items.sorted { $0.number.localizedStandardCompare($1.number) == .orderedAscending }) { s in
                        NavigationLink {
                            PisteDetailView(ref: s.number, osmDifficulty: s.difficulty, osmName: nil)
                        } label: {
                            HStack(spacing: 12) {
                                DifficultyBadge(difficulty: s.difficulty, text: s.number)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(s.title.count > 5 ? s.title : "Piste \(s.title)").font(.body.weight(.medium))
                                    Text([s.length.map { Fmt.km(Double($0)) }, s.isValleyRun ? "Talabfahrt" : nil]
                                        .compactMap { $0 }.joined(separator: " · "))
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                StatusDot(status: s.status)
                            }
                        }
                        .listRowBackground(Color.white.opacity(0.06))
                    }
                } header: {
                    HStack {
                        Text(diff.label)
                        Spacer()
                        Text("\(items.filter { $0.status == .open }.count)/\(items.count)")
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func hutSection(_ snap: LiveSnapshot) -> some View {
        let huts = snap.huts.filter { matches($0.name) && (!onlyOpen || $0.status == .open) }
            .sorted { ($0.status == .open ? 0 : 1, $0.name) < ($1.status == .open ? 0 : 1, $1.name) }
        Section {
            ForEach(huts) { hut in
                NavigationLink { HutDetailView(hut: hut) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "fork.knife")
                            .frame(width: 34, height: 34)
                            .background(Theme.color(hut.status).opacity(0.2), in: RoundedRectangle(cornerRadius: 8))
                            .foregroundStyle(Theme.color(hut.status))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(hut.name).font(.body.weight(.medium))
                            Text(hut.status.label).font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if resort.geo.hutsByKey[hut.key] != nil {
                            Image(systemName: "mappin.circle").foregroundStyle(.secondary)
                        }
                    }
                }
                .listRowBackground(Color.white.opacity(0.06))
            }
        } header: {
            Text("\(snap.openHuts) von \(snap.huts.count) geöffnet")
        }
    }
}

struct LiftRow: View {
    let lift: LiveLift
    var body: some View {
        HStack(spacing: 12) {
            LiftCodeBadge(code: lift.code ?? "•", status: lift.status)
            VStack(alignment: .leading, spacing: 2) {
                Text(lift.name).font(.body.weight(.medium)).lineLimit(1)
                Text(lift.type).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            if let v = lift.verticalRise {
                Text("↑\(v) m").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
            }
        }
    }
}

struct LiftDetailView: View {
    let lift: LiveLift
    var showMapButton = true
    @EnvironmentObject private var appState: AppState
    @AppStorage("favoriteLifts") private var favoritesRaw = ""
    @Query(sort: \SkiDay.start, order: .reverse) private var days: [SkiDay]
    @Environment(\.dismiss) private var dismiss

    private var isFavorite: Bool { favoritesRaw.split(separator: ",").contains { $0 == lift.key } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let url = lift.imageURL {
                    AsyncImage(url: url) { img in
                        img.resizable().scaledToFill()
                    } placeholder: {
                        Rectangle().fill(.white.opacity(0.05)).overlay(ProgressView())
                    }
                    .frame(height: 190)
                    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                    .overlay(alignment: .bottomLeading) {
                        StatusPill(status: lift.status).padding(12)
                    }
                    .tilt3D(strength: 4)
                }
                HStack(spacing: 14) {
                    LiftCodeBadge(code: lift.code ?? "•", status: lift.status).scaleEffect(1.35).padding(.leading, 6)
                    VStack(alignment: .leading) {
                        Text(lift.name).font(.title2.weight(.bold))
                        Text(lift.type).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button {
                        toggleFavorite()
                    } label: {
                        Image(systemName: isFavorite ? "star.fill" : "star")
                            .font(.title3)
                            .foregroundStyle(isFavorite ? .yellow : .secondary)
                            .frame(width: 44, height: 44)
                            .glassCircle()
                    }
                    .buttonStyle(.plain)
                    .sensoryFeedback(.selection, trigger: isFavorite)
                }
                GlassGroup {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                        if let v = lift.altitudeValley { statTile("Talstation", "\(v) m", "arrow.down.to.line") }
                        if let m = lift.altitudeMountain { statTile("Bergstation", "\(m) m", "mountain.2.fill") }
                        if let r = lift.verticalRise { statTile("Höhenunterschied", "\(r) m", "arrow.up.right") }
                        if let l = lift.length { statTile("Länge", Fmt.km(Double(l), digits: 2), "ruler") }
                        if let c = lift.capacity { statTile("Kapazität", "\(c) P/h", "person.3.fill") }
                        statTile("Heute gefahren", "\(ridesToday)×", "figure.skiing.downhill")
                    }
                }
                if let hours = lift.hours {
                    Card {
                        VStack(alignment: .leading, spacing: 6) {
                            Label("Betriebszeiten", systemImage: "clock").font(.headline)
                            Text(hours).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                if showMapButton {
                    Button {
                        appState.showOnMap(.lift(lift.key))
                        dismiss()
                    } label: {
                        Label("Auf der Karte zeigen", systemImage: "map")
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                    }
                    .prominentGlassButton()
                }
            }
            .padding(16)
        }
        .alpineBackground()
        .navigationTitle(lift.code ?? lift.name)
        .navigationBarTitleDisplayMode(.inline)
    }

    private var ridesToday: Int {
        guard let today = days.first, Calendar.current.isDateInToday(today.start) else { return 0 }
        return today.liftCounts.first { $0.key == lift.key }?.count ?? 0
    }

    private func statTile(_ title: String, _ value: String, _ icon: String) -> some View {
        Card(padding: 14) {
            Metric(title: title, value: value, icon: icon)
        }
    }

    private func toggleFavorite() {
        var set = favoritesRaw.split(separator: ",").map(String.init)
        if let i = set.firstIndex(of: lift.key) { set.remove(at: i) } else { set.append(lift.key) }
        favoritesRaw = set.joined(separator: ",")
    }
}

struct HutDetailView: View {
    let hut: LiveHut
    var showMapButton = true
    @EnvironmentObject private var appState: AppState
    @EnvironmentObject private var resort: ResortStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let url = hut.imageURL {
                    AsyncImage(url: url) { img in img.resizable().scaledToFill() } placeholder: {
                        Rectangle().fill(.white.opacity(0.05)).overlay(ProgressView())
                    }
                    .frame(height: 200)
                    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                    .tilt3D(strength: 4)
                }
                HStack {
                    Text(hut.name).font(.title.weight(.bold))
                    Spacer()
                    StatusPill(status: hut.status)
                }
                if let info = hut.info {
                    Card { Text(info).font(.subheadline) }
                }
                if showMapButton, let geo = resort.geo.hutsByKey[hut.key] {
                    Button {
                        appState.showOnMap(.point(geo.coordinate.latitude, geo.coordinate.longitude))
                        dismiss()
                    } label: {
                        Label("Auf der Karte zeigen", systemImage: "map").frame(maxWidth: .infinity).padding(.vertical, 6)
                    }
                    .prominentGlassButton()
                }
            }
            .padding(16)
        }
        .alpineBackground()
        .navigationTitle(hut.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
