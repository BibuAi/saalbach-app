import Foundation

enum LiveStatus: String, Codable {
    case open, closed, unknown

    init(_ raw: String?) {
        switch raw {
        case "open": self = .open
        case "closed": self = .closed
        default: self = .unknown
        }
    }

    var label: String {
        switch self {
        case .open: return "geöffnet"
        case .closed: return "geschlossen"
        case .unknown: return "keine Info"
        }
    }
}

struct LiveLift: Identifiable, Codable, Hashable {
    let id: String
    let key: String          // z. B. "B1" – verknüpft mit ResortGeo
    let code: String?        // "B1" falls vorhanden
    let name: String         // ohne Code
    let type: String         // "Einseilumlaufbahn"
    let status: LiveStatus
    let length: Int?
    let capacity: Int?
    let altitudeValley: Int?
    let altitudeMountain: Int?
    let hours: String?
    let imageURL: URL?

    var sector: Sector { Sector(code: code) }
    var verticalRise: Int? {
        guard let v = altitudeValley, let m = altitudeMountain else { return nil }
        return m - v
    }
    var displayTitle: String { code.map { "\($0) \(name)" } ?? name }
}

struct LiveSlope: Identifiable, Codable, Hashable {
    let id: String
    let number: String        // normalisiert, z. B. "30a"
    let title: String
    let difficulty: Difficulty
    let subtitle: String
    let status: LiveStatus
    let length: Int?

    var isRoute: Bool { subtitle.localizedCaseInsensitiveContains("route") }
    var isValleyRun: Bool { subtitle.localizedCaseInsensitiveContains("talabfahrt") }
}

struct LiveHut: Identifiable, Codable, Hashable {
    let id: String
    let key: String
    let name: String
    let status: LiveStatus
    let info: String?
    let imageURL: URL?
}

struct Webcam: Identifiable, Codable, Hashable {
    let id: String
    let title: String
    let imageURL: URL
    let linkURL: URL?
    let provider: String
}

struct LiveSnapshot: Codable {
    let fetchedAt: Date
    let sourceUpdate: String?
    let lifts: [LiveLift]
    let slopes: [LiveSlope]
    let huts: [LiveHut]
    let webcams: [Webcam]

    var openLifts: Int { lifts.filter { $0.status == .open }.count }
    var openSlopes: [LiveSlope] { slopes.filter { $0.status == .open } }
    var openSlopeKm: Double { Double(openSlopes.compactMap(\.length).reduce(0, +)) / 1000 }
    var totalSlopeKm: Double { Double(slopes.compactMap(\.length).reduce(0, +)) / 1000 }
    var openHuts: Int { huts.filter { $0.status == .open }.count }

    func liftStatus(key: String) -> LiveStatus { liftsByKey[key]?.status ?? .unknown }
    func slopeStatus(ref: String?) -> LiveStatus {
        guard let ref else { return .unknown }
        return slopesByNumber[ref]?.status ?? .unknown
    }
    var liftsByKey: [String: LiveLift] { Dictionary(lifts.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a }) }
    var slopesByNumber: [String: LiveSlope] { Dictionary(slopes.map { ($0.number, $0) }, uniquingKeysWith: { a, _ in a }) }
    var hutsByKey: [String: LiveHut] { Dictionary(huts.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a }) }
}

/// Bereiche des Skicircus nach Lift-Buchstaben.
enum Sector: String, CaseIterable, Identifiable {
    case a = "A", b = "B", c = "C", d = "D", e = "E", f = "F", g = "G", h = "H", i = "I", l = "L", other = "–"
    var id: String { rawValue }

    init(code: String?) {
        guard let c = code?.first.map(String.init), let s = Sector(rawValue: c) else { self = .other; return }
        self = s
    }

    var name: String {
        switch self {
        case .a: return "Schattberg · Saalbach"
        case .b: return "Zwölferkogel · Hinterglemm"
        case .c: return "Hochalm · Hinterglemm"
        case .d: return "Reiterkogel · Hasenauer"
        case .e: return "Reckmoos · Fieberbrunn"
        case .f: return "Streuböden · Fieberbrunn"
        case .g: return "Bernkogel · Saalbach"
        case .h: return "Kohlmais · Saalbach"
        case .i: return "Schönleiten · Viehhofen"
        case .l: return "Asitz · Leogang"
        case .other: return "Weitere"
        }
    }
}

// MARK: - Parser für die Intermaps-Daten

enum LiveParser {
    static let codeRegex = try! NSRegularExpression(pattern: "^[A-Z][0-9]{1,2}[a-z]?$")

    static func isCode(_ s: String) -> Bool {
        codeRegex.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil
    }

    /// Muss identisch zu `norm()` in tools/build_geodata.py sein.
    static func norm(_ s: String) -> String {
        var t = s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "de_DE")).lowercased()
        for w in ["bahn", "lift", "express", "x-press"] { t = t.replacingOccurrences(of: w, with: "") }
        return String(t.unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) && $0.isASCII })
    }

    static func normSlope(_ s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespaces).lowercased()
        let stripped = String(t.drop(while: { $0 == "0" }))
        return stripped.isEmpty ? t : stripped
    }

    static func parse(_ data: Data) throws -> LiveSnapshot {
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw URLError(.cannotParseResponse)
        }
        let lifts: [LiveLift] = (root["lifts"] as? [[String: Any]] ?? []).compactMap { item in
            guard let p = item["popup"] as? [String: Any], let title = p["title"] as? String else { return nil }
            let first = String(title.split(separator: " ").first ?? "")
            let code = isCode(first) ? first : nil
            let name = code != nil ? String(title.dropFirst(first.count)).trimmingCharacters(in: .whitespaces) : title
            let info = p["additional-info"] as? [String: Any] ?? [:]
            let img = (p["info"] as? [String: Any])?["img"] as? String
            return LiveLift(
                id: "\(p["id"] ?? title)", key: code ?? norm(title), code: code, name: name,
                type: p["subtitle"] as? String ?? "Lift",
                status: LiveStatus(p["status"] as? String),
                length: int(info["length"]), capacity: int(info["capacity"]),
                altitudeValley: int(info["altitude-valley"]), altitudeMountain: int(info["altitude-mountain"]),
                hours: clean(p["searchdesc"] as? String), imageURL: url(img))
        }
        let slopes: [LiveSlope] = (root["slopes"] as? [[String: Any]] ?? []).compactMap { item in
            guard let p = item["popup"] as? [String: Any], let title = p["title"] as? String else { return nil }
            let number = (p["number"] as? String) ?? title
            let subtitle = p["subtitle"] as? String ?? ""
            let info = p["additional-info"] as? [String: Any] ?? [:]
            return LiveSlope(
                id: "\(p["id"] ?? title)", number: normSlope(number), title: title,
                difficulty: Difficulty(intermaps: p["difficulty"] as? String, subtitle: subtitle),
                subtitle: subtitle, status: LiveStatus(p["status"] as? String), length: int(info["length"]))
        }
        let pois = root["pois"] as? [String: Any] ?? [:]
        let huts: [LiveHut] = (pois["202"] as? [[String: Any]] ?? []).compactMap { item in
            guard let p = item["popup"] as? [String: Any], let title = p["title"] as? String else { return nil }
            let img = (p["info"] as? [String: Any])?["img"] as? String
            return LiveHut(id: "\(p["id"] ?? title)", key: norm(title), name: title,
                           status: LiveStatus(p["status"] as? String),
                           info: clean(p["searchdesc"] as? String), imageURL: url(img))
        }
        var webcams: [Webcam] = []
        for (type, provider) in [("2807", "Panomax"), ("2809", "Webcam"), ("2816", "feratel"), ("2820", "Livestream")] {
            for item in pois[type] as? [[String: Any]] ?? [] {
                guard let p = item["popup"] as? [String: Any], let title = p["title"] as? String,
                      let img = url((p["info"] as? [String: Any])?["img"] as? String) else { continue }
                let link = url(p["desc"] as? String)
                webcams.append(Webcam(id: "\(p["id"] ?? title)", title: title, imageURL: img,
                                      linkURL: link, provider: provider))
            }
        }
        return LiveSnapshot(fetchedAt: Date(), sourceUpdate: root["lastUpdate"] as? String,
                            lifts: lifts, slopes: slopes, huts: huts, webcams: webcams)
    }

    private static func int(_ v: Any?) -> Int? {
        if let i = v as? Int { return i }
        if let d = v as? Double { return Int(d) }
        if let s = v as? String { return Int(s) }
        return nil
    }

    private static func url(_ s: String?) -> URL? {
        guard let s, s.hasPrefix("http") else { return nil }
        let fixed = s.replacingOccurrences(of: "http://", with: "https://")
        return URL(string: fixed) ?? URL(string: fixed.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")
    }

    private static func clean(_ s: String?) -> String? {
        guard let s = s?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        return s
    }
}
