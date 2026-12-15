import Foundation
import SwiftUI

struct WeatherPoint: Identifiable {
    let id: String
    let name: String
    let elevation: Int
    let current: Current
    let days: [Day]
    let snowLast24h: Double
    let snowLast48h: Double
    let freezingLevel: Int?

    struct Current {
        let temperature: Double
        let feelsLike: Double
        let code: Int
        let wind: Double
        let gusts: Double
        let cloudCover: Int
        let isDay: Bool
        let snowDepth: Double?
    }

    struct Day: Identifiable {
        var id: Date { date }
        let date: Date
        let code: Int
        let tMax: Double
        let tMin: Double
        let snowfall: Double
        let sunshineHours: Double
        let windMax: Double
    }
}

@MainActor
final class WeatherStore: ObservableObject {
    @Published private(set) var points: [WeatherPoint] = []
    @Published private(set) var lastUpdate: Date?
    @Published private(set) var lastError: String?

    private static let locations: [(id: String, name: String, lat: Double, lon: Double, ele: Int)] = [
        ("tal", "Tal · Saalbach", 47.3913, 12.6367, 1003),
        ("berg", "Berg · Schattberg", 47.3679, 12.6380, 2020),
    ]

    func refreshIfNeeded() async {
        if let last = lastUpdate, Date().timeIntervalSince(last) < 30 * 60, !points.isEmpty { return }
        await refresh()
    }

    func refresh() async {
        let locs = Self.locations
        var comps = URLComponents(string: "https://api.open-meteo.com/v1/forecast")!
        comps.queryItems = [
            .init(name: "latitude", value: locs.map { String($0.lat) }.joined(separator: ",")),
            .init(name: "longitude", value: locs.map { String($0.lon) }.joined(separator: ",")),
            .init(name: "elevation", value: locs.map { String($0.ele) }.joined(separator: ",")),
            .init(name: "current", value: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,cloud_cover,is_day,snow_depth"),
            .init(name: "hourly", value: "snowfall,freezing_level_height"),
            .init(name: "daily", value: "weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,sunshine_duration,wind_speed_10m_max"),
            .init(name: "timezone", value: "Europe/Vienna"),
            .init(name: "forecast_days", value: "7"),
            .init(name: "past_days", value: "2"),
        ]
        do {
            let (data, _) = try await URLSession.shared.data(from: comps.url!)
            let decoded = try JSONDecoder().decode([OMResponse].self, from: data)
            points = zip(locs, decoded).map { loc, r in r.toPoint(id: loc.id, name: loc.name, elevation: loc.ele) }
            lastUpdate = Date()
            lastError = nil
        } catch {
            lastError = "Wetter konnte nicht geladen werden."
        }
    }
}

// MARK: - Open-Meteo

private struct OMResponse: Decodable {
    struct Current: Decodable {
        let temperature_2m: Double?
        let apparent_temperature: Double?
        let weather_code: Int?
        let wind_speed_10m: Double?
        let wind_gusts_10m: Double?
        let cloud_cover: Double?
        let is_day: Int?
        let snow_depth: Double?
    }
    struct Hourly: Decodable {
        let time: [String]
        let snowfall: [Double?]
        let freezing_level_height: [Double?]?
    }
    struct Daily: Decodable {
        let time: [String]
        let weather_code: [Int?]
        let temperature_2m_max: [Double?]
        let temperature_2m_min: [Double?]
        let snowfall_sum: [Double?]
        let sunshine_duration: [Double?]
        let wind_speed_10m_max: [Double?]
    }
    let current: Current
    let hourly: Hourly
    let daily: Daily

    func toPoint(id: String, name: String, elevation: Int) -> WeatherPoint {
        let hourFmt = DateFormatter()
        hourFmt.locale = Locale(identifier: "en_US_POSIX")
        hourFmt.timeZone = TimeZone(identifier: "Europe/Vienna")
        hourFmt.dateFormat = "yyyy-MM-dd'T'HH:mm"
        let dayFmt = DateFormatter()
        dayFmt.locale = hourFmt.locale
        dayFmt.timeZone = hourFmt.timeZone
        dayFmt.dateFormat = "yyyy-MM-dd"

        let now = Date()
        var snow24 = 0.0, snow48 = 0.0
        var freezing: Int?
        for (i, t) in hourly.time.enumerated() {
            guard let date = hourFmt.date(from: t) else { continue }
            let age = now.timeIntervalSince(date)
            let s = hourly.snowfall[safe: i].flatMap { $0 } ?? 0
            if age >= 0 && age < 24 * 3600 { snow24 += s }
            if age >= 0 && age < 48 * 3600 { snow48 += s }
            if freezing == nil, age < 3600, age >= 0, let f = hourly.freezing_level_height?[safe: i].flatMap({ $0 }) {
                freezing = Int(f)
            }
        }
        let today = Calendar.current.startOfDay(for: now)
        let days: [WeatherPoint.Day] = daily.time.enumerated().compactMap { i, t in
            guard let d = dayFmt.date(from: t), d >= today else { return nil }
            return WeatherPoint.Day(
                date: d, code: daily.weather_code[safe: i].flatMap { $0 } ?? 0,
                tMax: daily.temperature_2m_max[safe: i].flatMap { $0 } ?? 0,
                tMin: daily.temperature_2m_min[safe: i].flatMap { $0 } ?? 0,
                snowfall: daily.snowfall_sum[safe: i].flatMap { $0 } ?? 0,
                sunshineHours: (daily.sunshine_duration[safe: i].flatMap { $0 } ?? 0) / 3600,
                windMax: daily.wind_speed_10m_max[safe: i].flatMap { $0 } ?? 0)
        }
        return WeatherPoint(
            id: id, name: name, elevation: elevation,
            current: .init(temperature: current.temperature_2m ?? 0, feelsLike: current.apparent_temperature ?? 0,
                           code: current.weather_code ?? 0, wind: current.wind_speed_10m ?? 0,
                           gusts: current.wind_gusts_10m ?? 0, cloudCover: Int(current.cloud_cover ?? 0),
                           isDay: (current.is_day ?? 1) == 1, snowDepth: current.snow_depth),
            days: days, snowLast24h: snow24, snowLast48h: snow48, freezingLevel: freezing)
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}

enum WeatherCode {
    static func symbol(_ code: Int, isDay: Bool = true) -> String {
        switch code {
        case 0: return isDay ? "sun.max.fill" : "moon.stars.fill"
        case 1, 2: return isDay ? "cloud.sun.fill" : "cloud.moon.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67, 80...82: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 95...99: return "cloud.bolt.fill"
        default: return "cloud.fill"
        }
    }

    static func text(_ code: Int) -> String {
        switch code {
        case 0: return "Klar"
        case 1: return "Überwiegend klar"
        case 2: return "Teils bewölkt"
        case 3: return "Bedeckt"
        case 45, 48: return "Nebel"
        case 51...57: return "Nieselregen"
        case 61...67: return "Regen"
        case 71...75: return "Schneefall"
        case 77: return "Schneegriesel"
        case 80...82: return "Regenschauer"
        case 85, 86: return "Schneeschauer"
        case 95...99: return "Gewitter"
        default: return "–"
        }
    }
}
