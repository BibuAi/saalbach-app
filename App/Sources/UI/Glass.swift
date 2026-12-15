import SwiftUI
import CoreMotion

// MARK: - Liquid Glass mit Fallback
//
// Ab iOS 26 nutzt die App das native Liquid-Glass-Material (glassEffect),
// darunter ein Material-Fallback, damit die App ab iOS 17 läuft.

extension View {
    @ViewBuilder
    func glassCard(cornerRadius: CGFloat = 26, tint: Color? = nil, interactive: Bool = false) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(Self.makeGlass(tint: tint, interactive: interactive),
                             in: .rect(cornerRadius: cornerRadius))
        } else {
            self.background {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .overlay {
                        if let tint {
                            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous).fill(tint.opacity(0.18))
                        }
                    }
                    .overlay {
                        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                            .strokeBorder(LinearGradient(colors: [.white.opacity(0.35), .white.opacity(0.05)],
                                                         startPoint: .topLeading, endPoint: .bottomTrailing),
                                          lineWidth: 1)
                    }
                    .shadow(color: .black.opacity(0.25), radius: 18, y: 10)
            }
        }
    }

    @ViewBuilder
    func glassCapsule(tint: Color? = nil, interactive: Bool = true) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(Self.makeGlass(tint: tint, interactive: interactive), in: .capsule)
        } else {
            self.background {
                Capsule().fill(.ultraThinMaterial)
                    .overlay { if let tint { Capsule().fill(tint.opacity(0.25)) } }
                    .overlay { Capsule().strokeBorder(.white.opacity(0.2), lineWidth: 1) }
            }
        }
    }

    @ViewBuilder
    func glassCircle(tint: Color? = nil) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(Self.makeGlass(tint: tint, interactive: true), in: .circle)
        } else {
            self.background {
                Circle().fill(.ultraThinMaterial)
                    .overlay { if let tint { Circle().fill(tint.opacity(0.3)) } }
                    .overlay { Circle().strokeBorder(.white.opacity(0.2), lineWidth: 1) }
            }
        }
    }

    @available(iOS 26.0, *)
    fileprivate static func makeGlass(tint: Color?, interactive: Bool) -> Glass {
        var g = Glass.regular
        if let tint { g = g.tint(tint.opacity(0.55)) }
        if interactive { g = g.interactive() }
        return g
    }

    /// Hauptbutton (z. B. Tracker Start).
    @ViewBuilder
    func prominentGlassButton() -> some View {
        if #available(iOS 26.0, *) {
            self.buttonStyle(.glassProminent)
        } else {
            self.buttonStyle(.borderedProminent)
        }
    }

    @ViewBuilder
    func glassButton() -> some View {
        if #available(iOS 26.0, *) {
            self.buttonStyle(.glass)
        } else {
            self.buttonStyle(.bordered)
        }
    }

    /// Bildschirmhintergrund: lebendiger Alpen-Verlauf.
    func alpineBackground() -> some View {
        self.background { AlpineBackground().ignoresSafeArea() }
    }
}

/// Container, damit Glas-Elemente ab iOS 26 ineinanderfließen können.
struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = 16
    @ViewBuilder var content: Content
    var body: some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) { content }
        } else {
            content
        }
    }
}

// MARK: - Hintergrund

struct AlpineBackground: View {
    private static let colors: [Color] = [
        Color(red: 0.02, green: 0.05, blue: 0.16), Color(red: 0.05, green: 0.12, blue: 0.32), Color(red: 0.10, green: 0.06, blue: 0.28),
        Color(red: 0.02, green: 0.20, blue: 0.40), Color(red: 0.10, green: 0.32, blue: 0.62), Color(red: 0.28, green: 0.14, blue: 0.48),
        Color(red: 0.02, green: 0.05, blue: 0.12), Color(red: 0.04, green: 0.10, blue: 0.24), Color(red: 0.06, green: 0.04, blue: 0.16),
    ]

    private static func points(_ t: Double) -> [SIMD2<Float>] {
        let cx = Float(0.5 + 0.12 * sin(t * 0.21))
        let cy = Float(0.45 + 0.1 * cos(t * 0.17))
        let bx = Float(0.5 + 0.1 * cos(t * 0.13))
        return [SIMD2<Float>(0, 0), SIMD2<Float>(0.5, 0), SIMD2<Float>(1, 0),
                SIMD2<Float>(0, 0.5), SIMD2<Float>(cx, cy), SIMD2<Float>(1, 0.5),
                SIMD2<Float>(0, 1), SIMD2<Float>(bx, 1), SIMD2<Float>(1, 1)]
    }

    var body: some View {
        if #available(iOS 18.0, *) {
            TimelineView(.animation(minimumInterval: 1.0 / 15.0)) { ctx in
                MeshGradient(width: 3, height: 3,
                             points: Self.points(ctx.date.timeIntervalSinceReferenceDate),
                             colors: Self.colors)
            }
        } else {
            LinearGradient(colors: [Color(red: 0.03, green: 0.07, blue: 0.2), Color(red: 0.08, green: 0.22, blue: 0.48),
                                    Color(red: 0.05, green: 0.05, blue: 0.16)],
                           startPoint: .top, endPoint: .bottom)
        }
    }
}

// MARK: - 3D-Neigung über den Bewegungssensor

@MainActor
final class TiltManager: ObservableObject {
    static let shared = TiltManager()
    @Published var pitch: Double = 0
    @Published var roll: Double = 0
    private let motion = CMMotionManager()
    private var users = 0

    func start() {
        users += 1
        guard users == 1, motion.isDeviceMotionAvailable else { return }
        motion.deviceMotionUpdateInterval = 1 / 30
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let a = data?.attitude else { return }
            // leicht geglättet und begrenzt
            self.pitch = self.pitch * 0.8 + max(-0.5, min(0.5, a.pitch - 0.7)) * 0.2
            self.roll = self.roll * 0.8 + max(-0.5, min(0.5, a.roll)) * 0.2
        }
    }

    func stop() {
        users = max(0, users - 1)
        if users == 0 { motion.stopDeviceMotionUpdates() }
    }
}

/// Lässt eine Karte je nach Haltung des iPhones leicht in 3D kippen, mit Glanzlicht.
struct Tilt3D: ViewModifier {
    @ObservedObject private var tilt = TiltManager.shared
    var strength: Double = 10

    func body(content: Content) -> some View {
        content
            .overlay {
                LinearGradient(colors: [.white.opacity(0.22), .clear, .clear],
                               startPoint: UnitPoint(x: 0.5 + tilt.roll, y: 0.0 + tilt.pitch),
                               endPoint: UnitPoint(x: 0.5 - tilt.roll, y: 1.0))
                    .blendMode(.plusLighter)
                    .allowsHitTesting(false)
                    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
            .rotation3DEffect(.degrees(tilt.roll * strength * 2), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
            .rotation3DEffect(.degrees(-tilt.pitch * strength * 2), axis: (x: 1, y: 0, z: 0), perspective: 0.6)
            .onAppear { tilt.start() }
            .onDisappear { tilt.stop() }
    }
}

extension View {
    func tilt3D(strength: Double = 10) -> some View { modifier(Tilt3D(strength: strength)) }
}

/// Große, futuristische Zahl mit Verlauf.
struct GlowNumber: View {
    let text: String
    var size: CGFloat = 44
    var colors: [Color] = [.white, Color(red: 0.6, green: 0.85, blue: 1)]
    var body: some View {
        Text(text)
            .font(.system(size: size, weight: .bold, design: .rounded))
            .monospacedDigit()
            .foregroundStyle(LinearGradient(colors: colors, startPoint: .top, endPoint: .bottom))
            .shadow(color: colors.last!.opacity(0.5), radius: 12)
            .contentTransition(.numericText())
            .lineLimit(1)
            .minimumScaleFactor(0.5)
    }
}
