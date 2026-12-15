import Foundation
import SwiftData
import CoreLocation

struct LiftCount: Codable, Hashable, Identifiable {
    var id: String { key }
    let key: String
    let name: String
    let count: Int
}

@Model
final class SkiDay {
    var id: UUID = UUID()
    var start: Date = Date()
    var end: Date = Date()
    var note: String = ""
    @Attribute(.externalStorage) var trackData: Data = Data()
    var statsData: Data = Data()
    var segmentsData: Data = Data()
    var liftCountsData: Data = Data()

    init(start: Date, end: Date, points: [TrackPoint], analysis: TrackAnalysis) {
        self.id = UUID()
        self.start = start
        self.end = end
        self.trackData = SkiDay.encodePoints(points)
        self.statsData = (try? JSONEncoder().encode(analysis.stats)) ?? Data()
        self.segmentsData = (try? JSONEncoder().encode(analysis.segments)) ?? Data()
        let counts = analysis.liftCounts.map { LiftCount(key: $0.key, name: $0.name, count: $0.count) }
        self.liftCountsData = (try? JSONEncoder().encode(counts)) ?? Data()
    }

    var stats: DayStats { (try? JSONDecoder().decode(DayStats.self, from: statsData)) ?? DayStats() }
    var segments: [TrackSegment] { (try? JSONDecoder().decode([TrackSegment].self, from: segmentsData)) ?? [] }
    var liftCounts: [LiftCount] { (try? JSONDecoder().decode([LiftCount].self, from: liftCountsData)) ?? [] }
    var points: [TrackPoint] { SkiDay.decodePoints(trackData) }

    var title: String {
        start.formatted(.dateTime.weekday(.wide).day().month(.wide))
    }

    static func encodePoints(_ pts: [TrackPoint]) -> Data {
        guard let raw = try? JSONEncoder().encode(pts) else { return Data() }
        return (try? (raw as NSData).compressed(using: .lzfse) as Data) ?? raw
    }

    static func decodePoints(_ data: Data) -> [TrackPoint] {
        if let raw = try? (data as NSData).decompressed(using: .lzfse) as Data,
           let pts = try? JSONDecoder().decode([TrackPoint].self, from: raw) { return pts }
        return (try? JSONDecoder().decode([TrackPoint].self, from: data)) ?? []
    }
}
