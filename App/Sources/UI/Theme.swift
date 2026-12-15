import SwiftUI
import UIKit

enum Theme {
    static let accent = Color(red: 0.35, green: 0.78, blue: 1.0)
    static let open = Color(red: 0.16, green: 0.72, blue: 0.38)
    static let closed = Color(red: 0.90, green: 0.25, blue: 0.25)
    static let unknown = Color.gray
    static let track = Color(red: 1.0, green: 0.45, blue: 0.0)

    static func color(_ status: LiveStatus) -> Color {
        switch status {
        case .open: return open
        case .closed: return closed
        case .unknown: return unknown
        }
    }

    static func uiColor(_ status: LiveStatus) -> UIColor { UIColor(color(status)) }

    static func color(_ d: Difficulty) -> Color {
        switch d {
        case .novice: return Color(red: 0.25, green: 0.75, blue: 0.35)
        case .easy: return Color(red: 0.10, green: 0.42, blue: 0.95)
        case .intermediate: return Color(red: 0.88, green: 0.15, blue: 0.15)
        case .advanced: return Color(white: 0.08)
        case .freeride: return Color(red: 0.95, green: 0.62, blue: 0.0)
        case .unknown: return Color(white: 0.55)
        }
    }

    static func uiColor(_ d: Difficulty) -> UIColor { UIColor(color(d)) }

    static let cardBackground = Color(.secondarySystemGroupedBackground)
}

enum Fmt {
    static func km(_ meters: Double, digits: Int = 1) -> String {
        String(format: "%.\(digits)f km", meters / 1000)
    }
    static func meters(_ m: Double) -> String {
        "\(Int(m.rounded()).formatted(.number.locale(Locale(identifier: "de_AT")))) m"
    }
    static func kmh(_ mps: Double) -> String { String(format: "%.0f km/h", max(0, mps) * 3.6) }
    static func duration(_ s: TimeInterval) -> String {
        let total = Int(max(0, s))
        let h = total / 3600, m = (total % 3600) / 60
        return h > 0 ? String(format: "%d:%02d h", h, m) : "\(m) min"
    }
    static func clock(_ s: TimeInterval) -> String {
        let total = Int(max(0, s))
        return String(format: "%d:%02d:%02d", total / 3600, (total % 3600) / 60, total % 60)
    }
    static func temp(_ c: Double) -> String { String(format: "%.0f°", c) }
    static func relative(_ d: Date) -> String {
        if abs(d.timeIntervalSinceNow) < 60 { return "gerade eben" }
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "de_AT")
        f.unitsStyle = .short
        return f.localizedString(for: d, relativeTo: Date())
    }
}

// MARK: - Bausteine

struct Card<Content: View>: View {
    var padding: CGFloat = 16
    var tint: Color? = nil
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .glassCard(tint: tint)
    }
}

struct StatusDot: View {
    let status: LiveStatus
    var size: CGFloat = 10
    var body: some View {
        Circle().fill(Theme.color(status)).frame(width: size, height: size)
    }
}

struct StatusPill: View {
    let status: LiveStatus
    var body: some View {
        Text(status.label)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Theme.color(status).opacity(0.15), in: Capsule())
            .foregroundStyle(Theme.color(status))
    }
}

struct DifficultyBadge: View {
    let difficulty: Difficulty
    let text: String
    var body: some View {
        Text(text)
            .font(.caption.weight(.bold).monospacedDigit())
            .foregroundStyle(.white)
            .frame(minWidth: 34, minHeight: 24)
            .padding(.horizontal, 4)
            .background(Theme.color(difficulty), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
    }
}

struct LiftCodeBadge: View {
    let code: String
    let status: LiveStatus
    var body: some View {
        Text(code)
            .font(.caption.weight(.heavy).monospacedDigit())
            .foregroundStyle(.white)
            .frame(minWidth: 36, minHeight: 26)
            .padding(.horizontal, 3)
            .background(Theme.color(status), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
    }
}

struct Metric: View {
    let title: String
    let value: String
    var icon: String? = nil
    var big = false
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                if let icon { Image(systemName: icon).font(.caption2) }
                Text(title).font(.caption)
            }
            .foregroundStyle(.secondary)
            Text(value)
                .font(big ? .system(size: 34, weight: .bold, design: .rounded) : .system(.title3, design: .rounded).weight(.semibold))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct SectionHeader: View {
    let title: String
    var trailing: String? = nil
    var body: some View {
        HStack {
            Text(title.uppercased()).font(.caption.weight(.heavy)).tracking(1.5).foregroundStyle(.secondary)
            Spacer()
            if let trailing { Text(trailing).font(.footnote).foregroundStyle(.secondary) }
        }
        .padding(.horizontal, 4)
    }
}

struct ProgressRing: View {
    let value: Double
    let color: Color
    var lineWidth: CGFloat = 10
    var body: some View {
        ZStack {
            Circle().stroke(color.opacity(0.18), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, value)))
                .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}
