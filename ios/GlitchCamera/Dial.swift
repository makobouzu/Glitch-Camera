import SwiftUI

/// A ruler that slides under a fixed needle. The higher the value, the more of its marks are broken.
struct Dial: View {
    @Binding var value: Double
    let label: String
    @State private var from: Double?
    @Environment(\.accessibilityReduceMotion) private var still
    private let step = 9.0, count = 50
    private let feel = UISelectionFeedbackGenerator()

    private func hash(_ a: Double, _ b: Double) -> Double { let s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s) }

    var body: some View {
        TimelineView(.animation(minimumInterval: 0.11, paused: still)) { clock in
            Canvas { c, size in draw(c, size, still ? 0 : floor(clock.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1000) / 0.11)) }
        }
        .frame(height: 54).contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 0).onChanged { g in
            let start = from ?? value; from = start
            set(start - g.translation.width / (step * Double(count)))
        }.onEnded { _ in from = nil })
        .accessibilityElement().accessibilityLabel(label).accessibilityValue("\(Int((value * 100).rounded()))%")
        .accessibilityAdjustableAction { set(value + ($0 == .increment ? 0.05 : -0.05)) }
    }

    private func set(_ x: Double) {
        let next = (min(1, max(0, x)) * 100).rounded() / 100
        guard next != value else { return }
        if Int(next * Double(count)) != Int(value * Double(count)) { feel.selectionChanged() }
        value = next
    }

    private func draw(_ c: GraphicsContext, _ size: CGSize, _ beat: Double) {
        let mid = size.width / 2, v = value
        for i in 0...count {
            let n = Double(i), x = mid + (n - v * Double(count)) * step
            guard x > -20, x < size.width + 20 else { continue }
            let long = i % 5 == 0 ? 20.0 : 12.0, y = (size.height - long) / 2, near = max(0, 1 - abs(x - mid) / mid)
            let ink = GraphicsContext.Shading.color(.white.opacity(pow(near, 0.6) * (n <= v * Double(count) + 0.01 ? 1 : 0.45)))
            if hash(n, floor(beat / 3 + hash(n, 9) * 5)) < v * 0.62 { // torn: slices of the mark slip sideways
                for k in 0..<4 {
                    let r = hash(n + Double(k) * 17, beat), slip = r > 0.3 ? (r - 0.5) * 16 * v : 0, tall = (long + 6) / 4
                    c.fill(Path(CGRect(x: x - 0.75 + slip, y: y - 3 + Double(k) * tall, width: r > 0.82 ? 9 : 1.5, height: tall - (r > 0.6 ? 1.5 : 0))), with: ink)
                }
            } else { c.fill(Path(CGRect(x: x - 0.75, y: y, width: 1.5, height: long)), with: ink) }
        }
        c.fill(Path(CGRect(x: mid - 1, y: (size.height - 32) / 2, width: 2, height: 32)), with: .color(.on))
    }
}
