import SwiftUI
import MapKit

struct MapScreen: View {
    @EnvironmentObject private var resort: ResortStore
    @EnvironmentObject private var tracker: TrackingManager
    @EnvironmentObject private var appState: AppState
    @AppStorage("mapStyle") private var styleRaw = MapStyleOption.standard.rawValue
    @AppStorage("mapShowClosed") private var showClosed = true
    @AppStorage("mapShowHuts") private var showHuts = true
    @State private var selection: MapSelection?
    @State private var localFocus: MapFocus?

    private var style: MapStyleOption { MapStyleOption(rawValue: styleRaw) ?? .standard }

    var body: some View {
        ZStack(alignment: .top) {
            ResortMapView(
                geo: resort.geo,
                snapshot: resort.snapshot,
                style: style,
                showClosed: showClosed,
                showHuts: showHuts,
                track: liveTrack,
                focus: localFocus ?? appState.mapFocus,
                onSelect: { selection = $0 })
                .ignoresSafeArea(edges: .top)

            VStack(spacing: 8) {
                header
                Spacer()
                HStack {
                    legend
                    Spacer()
                    VStack(spacing: 10) {
                        mapButton("location.fill") {
                            if let loc = tracker.lastLocation {
                                localFocus = .point(loc.coordinate.latitude, loc.coordinate.longitude)
                            } else {
                                tracker.startPreviewLocation()
                            }
                        }
                        mapButton("arrow.up.left.and.arrow.down.right") {
                            localFocus = .point(ResortGeo.center.latitude, ResortGeo.center.longitude)
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                                localFocus = nil
                            }
                        }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 12)
            }
        }
        .onAppear { tracker.startPreviewLocation() }
        .onDisappear { tracker.stopPreviewLocation() }
        .sheet(item: $selection) { sel in
            SelectionSheet(selection: sel)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    private var liveTrack: [TrackLine] {
        guard tracker.state != .idle, tracker.points.count > 1 else { return [] }
        return [TrackLine(coordinates: tracker.points.map(\.coordinate), isLift: false)]
    }

    private var header: some View {
        HStack(spacing: 8) {
            if let snap = resort.snapshot {
                HStack(spacing: 6) {
                    StatusDot(status: .open, size: 8)
                    Text("\(snap.openLifts)/\(snap.lifts.count) Lifte")
                    Text("·").foregroundStyle(.secondary)
                    Text(String(format: "%.0f km Pisten", snap.openSlopeKm))
                }
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 12).padding(.vertical, 8)
                .background(.regularMaterial, in: Capsule())
            }
            Spacer()
            Menu {
                Picker("Kartenstil", selection: $styleRaw) {
                    ForEach(MapStyleOption.allCases) { Text($0.label).tag($0.rawValue) }
                }
                Toggle("Geschlossene zeigen", isOn: $showClosed)
                Toggle("Hütten zeigen", isOn: $showHuts)
            } label: {
                Image(systemName: "square.3.layers.3d")
                    .font(.body.weight(.semibold))
                    .frame(width: 40, height: 40)
                    .background(.regularMaterial, in: Circle())
            }
        }
        .padding(.horizontal, 12)
        .padding(.top, 4)
    }

    private var legend: some View {
        HStack(spacing: 10) {
            legendItem(Theme.color(Difficulty.easy), "Blau")
            legendItem(Theme.color(Difficulty.intermediate), "Rot")
            legendItem(Theme.color(Difficulty.advanced), "Schwarz")
            legendItem(Theme.open, "Lift offen")
        }
        .font(.caption2.weight(.medium))
        .padding(.horizontal, 10).padding(.vertical, 6)
        .background(.regularMaterial, in: Capsule())
    }

    private func legendItem(_ color: Color, _ text: String) -> some View {
        HStack(spacing: 4) {
            RoundedRectangle(cornerRadius: 2).fill(color).frame(width: 12, height: 4)
            Text(text)
        }
    }

    private func mapButton(_ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.body.weight(.semibold))
                .frame(width: 44, height: 44)
                .background(.regularMaterial, in: Circle())
        }
        .buttonStyle(.plain)
    }
}

/// Inhalt der Detail-Sheets für Auswahl auf der Karte.
struct SelectionSheet: View {
    let selection: MapSelection
    @EnvironmentObject private var resort: ResortStore

    var body: some View {
        NavigationStack {
            Group {
                switch selection {
                case .lift(let key):
                    if let lift = resort.lift(key: key) {
                        LiftDetailView(lift: lift, showMapButton: false)
                    } else {
                        ContentUnavailableView("Keine Live-Daten", systemImage: "cablecar",
                                               description: Text(resort.geo.liftsByKey[key]?.first?.name ?? key))
                    }
                case .piste(let ref, let diff, let name):
                    PisteDetailView(ref: ref, osmDifficulty: diff, osmName: name)
                case .hut(let key):
                    if let hut = resort.snapshot?.hutsByKey[key] {
                        HutDetailView(hut: hut, showMapButton: false)
                    } else {
                        ContentUnavailableView("Hütte", systemImage: "fork.knife")
                    }
                }
            }
        }
    }
}

struct PisteDetailView: View {
    let ref: String?
    let osmDifficulty: Difficulty
    let osmName: String?
    @EnvironmentObject private var resort: ResortStore

    var body: some View {
        let live = ref.flatMap { resort.snapshot?.slopesByNumber[$0] }
        List {
            Section {
                HStack(spacing: 14) {
                    DifficultyBadge(difficulty: live?.difficulty ?? osmDifficulty, text: ref ?? "–")
                        .scaleEffect(1.3)
                        .padding(.leading, 6)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(ref.map { "Piste \($0)" } ?? (osmName ?? "Pistenabschnitt"))
                            .font(.title2.weight(.bold))
                        Text(live?.subtitle ?? osmDifficulty.label)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                }
                .padding(.vertical, 6)
            }
            Section("Status") {
                HStack {
                    Text("Aktuell")
                    Spacer()
                    StatusPill(status: live?.status ?? .unknown)
                }
                if let len = live?.length {
                    LabeledContent("Länge", value: Fmt.km(Double(len), digits: 1))
                }
                if let name = osmName, ref != nil {
                    LabeledContent("Name", value: name)
                }
                if live?.isValleyRun == true {
                    Label("Talabfahrt", systemImage: "arrow.down.to.line")
                }
            }
            if ref == nil {
                Section {
                    Text("Für diesen Abschnitt gibt es keine Pistennummer – meist ein Verbindungsweg.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle(ref.map { "Piste \($0)" } ?? "Piste")
        .navigationBarTitleDisplayMode(.inline)
    }
}
