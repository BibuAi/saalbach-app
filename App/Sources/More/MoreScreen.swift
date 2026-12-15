import SwiftUI
import SwiftData

struct MoreScreen: View {
    @EnvironmentObject private var resort: ResortStore
    @EnvironmentObject private var tracker: TrackingManager
    @AppStorage("batterySaver") private var batterySaver = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    NavigationLink { SkilineView() } label: {
                        row("Skiline", "Deine Skipass-Höhenmeter & Skimovies", "chart.line.uptrend.xyaxis", .pink)
                    }
                    NavigationLink { WebcamsView() } label: {
                        row("Webcams", "\(resort.snapshot?.webcams.count ?? 0) Kameras live", "video.fill", .blue)
                    }
                    NavigationLink { HutsMapShortcut() } label: {
                        row("Hütten", "\(resort.snapshot?.openHuts ?? 0) geöffnet", "fork.knife", .brown)
                    }
                }
                .listRowBackground(Color.white.opacity(0.06))

                Section("Tracker") {
                    Toggle(isOn: $batterySaver) {
                        row("Akku-Sparmodus", "Etwas ungenauer, hält länger durch", "battery.75percent", .green)
                    }
                    if tracker.authorization == .notDetermined {
                        Button("Standortzugriff erlauben") { tracker.requestPermission() }
                    }
                }
                .listRowBackground(Color.white.opacity(0.06))

                Section("Tipps") {
                    Label("Der Tracker läuft auch bei gesperrtem Bildschirm. Wird die App beendet, setzt sie die Aufzeichnung beim nächsten Öffnen automatisch fort.",
                          systemImage: "lock.iphone")
                    Label("Tippe auf der Karte auf eine Piste oder einen Lift für Details und Live-Status.",
                          systemImage: "hand.tap")
                    Label("Im 3D-Flyover fliegst du deinen Skitag über echtes Gelände nach.",
                          systemImage: "view.3d")
                }
                .font(.footnote)
                .listRowBackground(Color.white.opacity(0.06))

                Section("Über") {
                    LabeledContent("Version", value: appVersion)
                    Link(destination: URL(string: "https://github.com/BibuAi/saalbach-app")!) {
                        Label("Quellcode auf GitHub", systemImage: "chevron.left.forwardslash.chevron.right")
                    }
                    Text("Inoffizielle App, nicht verbunden mit den Bergbahnen oder dem Tourismusverband. Live-Status über Intermaps, Karte © OpenStreetMap-Mitwirkende (ODbL), Topo-Karte © OpenTopoMap (CC-BY-SA), Wetter Open-Meteo.com (CC BY 4.0).")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .listRowBackground(Color.white.opacity(0.06))
            }
            .scrollContentBackground(.hidden)
            .alpineBackground()
            .navigationTitle("Mehr")
        }
    }

    private var appVersion: String {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        let b = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?"
        return "\(v) (\(b))"
    }

    private func row(_ title: String, _ subtitle: String, _ icon: String, _ color: Color) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.body.weight(.semibold))
                .foregroundStyle(.white)
                .frame(width: 34, height: 34)
                .background(color.gradient, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.medium))
                Text(subtitle).font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}

/// Springt zur Hütten-Liste.
struct HutsMapShortcut: View {
    @EnvironmentObject private var resort: ResortStore
    var body: some View {
        List {
            if let huts = resort.snapshot?.huts.sorted(by: { ($0.status == .open ? 0 : 1, $0.name) < ($1.status == .open ? 0 : 1, $1.name) }) {
                ForEach(huts) { hut in
                    NavigationLink { HutDetailView(hut: hut) } label: {
                        HStack {
                            StatusDot(status: hut.status)
                            Text(hut.name)
                        }
                    }
                    .listRowBackground(Color.white.opacity(0.06))
                }
            }
        }
        .scrollContentBackground(.hidden)
        .alpineBackground()
        .navigationTitle("Hütten")
    }
}

// MARK: - Webcams

struct WebcamsView: View {
    @EnvironmentObject private var resort: ResortStore
    @State private var reloadToken = UUID()

    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                ForEach(resort.snapshot?.webcams ?? []) { cam in
                    NavigationLink { WebcamDetailView(cam: cam) } label: {
                        WebcamTile(cam: cam, width: nil, reloadToken: reloadToken)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(16)
        }
        .alpineBackground()
        .navigationTitle("Webcams")
        .refreshable { reloadToken = UUID() }
    }
}

struct WebcamTile: View {
    let cam: Webcam
    var width: CGFloat?
    var reloadToken = UUID()

    var body: some View {
        AsyncImage(url: cacheBusted(cam.imageURL)) { phase in
            switch phase {
            case .success(let img): img.resizable().scaledToFill()
            case .failure: Image(systemName: "video.slash").font(.title).foregroundStyle(.secondary)
            default: ProgressView()
            }
        }
        .frame(width: width, height: 140)
        .frame(maxWidth: width == nil ? .infinity : nil)
        .background(.black.opacity(0.3))
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(alignment: .bottomLeading) {
            VStack(alignment: .leading, spacing: 0) {
                Text(cam.title).font(.caption.weight(.bold)).lineLimit(1)
                Text(cam.provider).font(.caption2).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 10).padding(.vertical, 6)
            .glassCard(cornerRadius: 14)
            .padding(8)
        }
        .id(reloadToken)
    }

    private func cacheBusted(_ url: URL) -> URL {
        guard var comps = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
        var items = comps.queryItems ?? []
        items.append(URLQueryItem(name: "_pr", value: String(Int(Date().timeIntervalSince1970 / 300))))
        comps.queryItems = items
        return comps.url ?? url
    }
}

struct WebcamDetailView: View {
    let cam: Webcam
    @State private var scale: CGFloat = 1

    var body: some View {
        VStack(spacing: 16) {
            AsyncImage(url: cam.imageURL) { img in
                img.resizable().scaledToFit()
                    .scaleEffect(scale)
                    .gesture(MagnifyGesture().onChanged { scale = max(1, $0.magnification) }.onEnded { _ in
                        withAnimation(.spring) { scale = 1 }
                    })
            } placeholder: { ProgressView().frame(height: 240) }
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            if let link = cam.linkURL {
                Link(destination: link) {
                    Label(cam.provider == "Panomax" ? "360°-Panorama öffnen" : "Live öffnen", systemImage: "arrow.up.right.square")
                        .frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .prominentGlassButton()
            }
            Spacer()
        }
        .padding(16)
        .alpineBackground()
        .navigationTitle(cam.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
