import Foundation
import SwiftUI

@MainActor
final class ResortStore: ObservableObject {
    static let liveURL = URL(string: "https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data?lang=de")!

    @Published private(set) var snapshot: LiveSnapshot?
    @Published private(set) var isLoading = false
    @Published private(set) var lastError: String?

    let geo = ResortGeo.shared
    private var timer: Timer?

    private var cacheURL: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("live.json")
    }

    init() {
        if let data = try? Data(contentsOf: cacheURL),
           let cached = try? JSONDecoder.iso.decode(LiveSnapshot.self, from: data) {
            snapshot = cached
        }
    }

    var isStale: Bool {
        guard let s = snapshot else { return true }
        return Date().timeIntervalSince(s.fetchedAt) > 15 * 60
    }

    func startAutoRefresh() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 5 * 60, repeats: true) { [weak self] _ in
            Task { await self?.refresh() }
        }
        Task { await refresh() }
    }

    func stopAutoRefresh() {
        timer?.invalidate()
        timer = nil
    }

    func refresh() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            var req = URLRequest(url: Self.liveURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
            req.setValue("Pistenradar/1.0 (iOS)", forHTTPHeaderField: "User-Agent")
            let (data, response) = try await URLSession.shared.data(for: req)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            let parsed = try LiveParser.parse(data)
            snapshot = parsed
            lastError = nil
            if let encoded = try? JSONEncoder.iso.encode(parsed) {
                try? encoded.write(to: cacheURL, options: .atomic)
            }
        } catch {
            lastError = "Live-Daten konnten nicht geladen werden."
        }
    }

    func lift(key: String) -> LiveLift? { snapshot?.liftsByKey[key] }
}

extension JSONDecoder {
    static let iso: JSONDecoder = {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }()
}

extension JSONEncoder {
    static let iso: JSONEncoder = {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        return e
    }()
}
