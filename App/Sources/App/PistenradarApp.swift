import SwiftUI
import SwiftData

@main
struct PistenradarApp: App {
    @StateObject private var resort = ResortStore()
    @StateObject private var weather = WeatherStore()
    @StateObject private var tracker = TrackingManager()
    @StateObject private var appState = AppState()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(resort)
                .environmentObject(weather)
                .environmentObject(tracker)
                .environmentObject(appState)
                .tint(Theme.accent)
                .preferredColorScheme(.dark)
        }
        .modelContainer(for: SkiDay.self)
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active:
                resort.startAutoRefresh()
                Task { await weather.refreshIfNeeded() }
            case .background:
                resort.stopAutoRefresh()
            default:
                break
            }
        }
    }
}

/// Navigation zwischen Tabs (z. B. "Auf Karte zeigen").
@MainActor
final class AppState: ObservableObject {
    enum Tab: Hashable { case today, map, lifts, tracker, more }
    @Published var tab: Tab = .today
    @Published var mapFocus: MapFocus?

    init() {
        // Startparameter `-startTab map` (für Screenshots)
        switch UserDefaults.standard.string(forKey: "startTab") {
        case "map": tab = .map
        case "lifts": tab = .lifts
        case "tracker": tab = .tracker
        case "more": tab = .more
        default: tab = .today
        }
    }

    func showOnMap(_ focus: MapFocus) {
        mapFocus = focus
        tab = .map
    }
}

struct MapFocus: Equatable {
    let id = UUID()
    let liftKey: String?
    let pisteRef: String?
    let coordinate: (Double, Double)?
    var overview: Bool = false

    static func == (a: MapFocus, b: MapFocus) -> Bool { a.id == b.id }

    static var overviewFocus: MapFocus { MapFocus(liftKey: nil, pisteRef: nil, coordinate: nil, overview: true) }

    static func lift(_ key: String) -> MapFocus { MapFocus(liftKey: key, pisteRef: nil, coordinate: nil) }
    static func piste(_ ref: String) -> MapFocus { MapFocus(liftKey: nil, pisteRef: ref, coordinate: nil) }
    static func point(_ lat: Double, _ lon: Double) -> MapFocus { MapFocus(liftKey: nil, pisteRef: nil, coordinate: (lat, lon)) }
}

struct RootView: View {
    @EnvironmentObject private var appState: AppState
    @EnvironmentObject private var tracker: TrackingManager
    @Environment(\.modelContext) private var context

    var body: some View {
        TabView(selection: $appState.tab) {
            TodayView()
                .tabItem { Label("Heute", systemImage: "sun.snow.fill") }
                .tag(AppState.Tab.today)
            MapScreen()
                .tabItem { Label("Karte", systemImage: "map.fill") }
                .tag(AppState.Tab.map)
            LiftsScreen()
                .tabItem { Label("Lifte & Pisten", systemImage: "cablecar.fill") }
                .tag(AppState.Tab.lifts)
            TrackerScreen()
                .tabItem {
                    Label("Tracker", systemImage: tracker.state == .recording ? "record.circle.fill" : "figure.skiing.downhill")
                }
                .tag(AppState.Tab.tracker)
            MoreScreen()
                .tabItem { Label("Mehr", systemImage: "square.grid.2x2.fill") }
                .tag(AppState.Tab.more)
        }
        .modifier(TrackerAccessory())
        .task { DemoData.insertIfNeeded(context: context) }
    }
}

/// iOS 26: Mini-Tracker als Liquid-Glass-Zubehör über der Tab-Leiste.
struct TrackerAccessory: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content
                .tabBarMinimizeBehavior(.onScrollDown)
                .tabViewBottomAccessory { MiniTrackerBar() }
        } else {
            content
        }
    }
}

struct MiniTrackerBar: View {
    @EnvironmentObject private var tracker: TrackingManager
    @EnvironmentObject private var appState: AppState

    var body: some View {
        let st = tracker.analysis?.stats ?? DayStats()
        HStack(spacing: 12) {
            if tracker.state == .idle {
                Image(systemName: "figure.skiing.downhill").foregroundStyle(Theme.track)
                Text("Bereit für die Piste").font(.subheadline.weight(.medium))
                Spacer()
                Button {
                    tracker.start()
                    appState.tab = .tracker
                } label: {
                    Image(systemName: "play.fill")
                }
            } else {
                Image(systemName: "record.circle")
                    .foregroundStyle(tracker.state == .recording ? Theme.closed : .orange)
                    .symbolEffect(.pulse, isActive: tracker.state == .recording)
                Text(Fmt.kmh(tracker.currentSpeed)).font(.subheadline.weight(.bold).monospacedDigit())
                Text("\(st.runs) Abf. · \(Fmt.meters(st.descent))")
                    .font(.subheadline.monospacedDigit())
                    .foregroundStyle(.secondary)
                Spacer()
                Button {
                    if tracker.state == .recording { tracker.pause() } else { tracker.start() }
                } label: {
                    Image(systemName: tracker.state == .recording ? "pause.fill" : "play.fill")
                }
            }
        }
        .padding(.horizontal, 16)
        .contentShape(Rectangle())
        .onTapGesture { appState.tab = .tracker }
    }
}
