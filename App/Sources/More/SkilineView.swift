import SwiftUI
import WebKit

/// Skiline (skiline.cc) – Höhenmeter & Liftfahrten über die Skipass-Nummer.
/// Skiline bietet keine öffentliche API; die Anmeldung läuft daher im eingebetteten Web,
/// die Sitzung bleibt in der App gespeichert.
struct SkilineView: View {
    @StateObject private var web = WebState()
    @AppStorage("skilineIntroSeen") private var introSeen = false

    static let home = URL(string: "https://app.skiline.cc/de/pages/myskiline")!
    static let appStore = URL(string: "https://apps.apple.com/at/app/skiline/id406479148")!

    var body: some View {
        ZStack(alignment: .top) {
            SkilineWebView(state: web)
                .ignoresSafeArea(edges: .bottom)
            if web.progress < 1 {
                ProgressView(value: web.progress)
                    .tint(.pink)
                    .transition(.opacity)
            }
        }
        .navigationTitle("Skiline")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { web.goBack() } label: { Image(systemName: "chevron.backward") }
                    .disabled(!web.canGoBack)
                Button { web.reload() } label: { Image(systemName: "arrow.clockwise") }
                Menu {
                    Button("Startseite", systemImage: "house") { web.load(Self.home) }
                    Link(destination: Self.appStore) { Label("Skiline-App im App Store", systemImage: "arrow.up.forward.app") }
                    Button("Abmelden & Daten löschen", systemImage: "trash", role: .destructive) { web.clearData() }
                } label: { Image(systemName: "ellipsis.circle") }
            }
        }
        .sheet(isPresented: .constant(!introSeen)) {
            intro
                .presentationDetents([.medium])
                .interactiveDismissDisabled()
        }
    }

    private var intro: some View {
        VStack(alignment: .leading, spacing: 16) {
            Image(systemName: "chart.line.uptrend.xyaxis.circle.fill")
                .font(.system(size: 48)).foregroundStyle(.pink)
            Text("Skiline verbinden").font(.title2.weight(.bold))
            Text("Melde dich einmal mit deinem Skiline-Konto an und hinterlege deine Skipass-Nummer. Skiline zählt deine Liftfahrten über die Drehkreuze; der Pistenradar-Tracker misst parallel per GPS.")
                .foregroundStyle(.secondary)
            Text("Deine Anmeldedaten gehen nur an skiline.cc – Pistenradar speichert sie nicht.")
                .font(.footnote).foregroundStyle(.secondary)
            Button {
                introSeen = true
            } label: {
                Text("Weiter").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 6)
            }
            .prominentGlassButton()
            .tint(.pink)
        }
        .padding(24)
    }
}

@MainActor
final class WebState: NSObject, ObservableObject {
    @Published var progress: Double = 0
    @Published var canGoBack = false
    weak var webView: WKWebView?
    private var observers: [NSKeyValueObservation] = []

    func attach(_ wv: WKWebView) {
        webView = wv
        observers = [
            wv.observe(\.estimatedProgress) { [weak self] wv, _ in
                let p = wv.estimatedProgress
                Task { @MainActor in self?.progress = p }
            },
            wv.observe(\.canGoBack) { [weak self] wv, _ in
                let b = wv.canGoBack
                Task { @MainActor in self?.canGoBack = b }
            },
        ]
    }

    func goBack() { webView?.goBack() }
    func reload() { webView?.reload() }
    func load(_ url: URL) { webView?.load(URLRequest(url: url)) }

    func clearData() {
        WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
                                                modifiedSince: .distantPast) { [weak self] in
            Task { @MainActor in self?.load(SkilineView.home) }
        }
    }
}

struct SkilineWebView: UIViewRepresentable {
    let state: WebState

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()   // Login bleibt erhalten
        let wv = WKWebView(frame: .zero, configuration: config)
        wv.allowsBackForwardNavigationGestures = true
        wv.isOpaque = false
        wv.backgroundColor = .clear
        state.attach(wv)
        wv.load(URLRequest(url: SkilineView.home))
        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
