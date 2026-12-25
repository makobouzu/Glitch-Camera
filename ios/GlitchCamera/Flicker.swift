import CoreGraphics

/// The glitch comes and goes. Every person has a clock of their own; between "clear" and "broken" the rectangle stutters in strips.
/// Rectangles are 0...1 with y downwards.
final class Flicker {
    private struct Person {
        var box: CGRect
        var seen: Double
        var on: Bool = true
        var hits: Int = 1
        var from: Double
        var to: Double
        var tick: Double = 0
        var cover: Double = 1
        var strips: [CGRect] = []

        init(box: CGRect, seen: Double, from: Double, to: Double) {
            self.box = box; self.seen = seen; self.from = from; self.to = to
        }
    }
    private var people: [Person] = []
    static let width = 135, height = 240
    private var map = [UInt8](repeating: 0, count: width * height)

    private func rnd(_ a: Double, _ b: Double) -> Double { .random(in: a...b) }

    private func gap(_ a: CGRect, _ b: CGRect) -> Double {
        let size = max(0.04, (a.width + a.height + b.width + b.height) / 4)
        return hypot(a.midX - b.midX, a.midY - b.midY) / size
    }

    /// 0...1: how broken the picture is right now; the sound follows it.
    private(set) var level = 0.0

    func reset() { people = [] }

    /// Several rectangles on one person (whole body, upper body) become one, with one clock.
    private func merge(_ boxes: [CGRect]) -> [CGRect] {
        var out: [CGRect] = []
        for b in boxes.sorted(by: { $0.width * $0.height > $1.width * $1.height }) {
            let near = out.firstIndex { o in
                let both = o.intersection(b)
                return !both.isNull && both.width * both.height > 0.6 * b.width * b.height
            }
            if let near { out[near] = out[near].union(b) } else { out.append(b) }
        }
        return out
    }

    func update(_ boxes: [CGRect], at t: Double) {
        var left = Array(people.indices)
        for box in merge(boxes) {
            let near = left.map { ($0, gap(people[$0].box, box)) }.min { $0.1 < $1.1 }
            if let (i, d) = near, d < 0.9 {
                left.removeAll { $0 == i }
                people[i].box = box; people[i].seen = t; people[i].hits += 1
            } else { // whoever appears is glitched at once
                people.append(Person(box: box, seen: t, from: t, to: t + rnd(0.9, 1.8)))
            }
        }
        people.removeAll { t - $0.seen > 2 } // whoever comes back soon goes on where they were
    }

    /// amount 0: nobody is glitched. 1: always. Between: that share of the time, coming and going.
    /// grow: how far the rectangle reaches beyond the person.
    func draw(at t: Double, amount: Double, grow: Double, calm: Bool) -> [UInt8] {
        for i in map.indices { map[i] = 0 }
        level = 0
        guard amount > 0.015 else { return map }
        for i in people.indices where t - people[i].seen <= 0.35 && people[i].hits > 2 { // one missed frame is not a disappearance, one frame alone is not yet a person
            let box = people[i].box.insetBy(dx: -people[i].box.width * grow, dy: -people[i].box.height * grow * 0.6)
            if amount > 0.985 { fill(box); level = 1; continue }
            step(&people[i], t, amount, calm)
            let p = people[i]
            level = max(level, p.cover)
            if p.cover == 1 { fill(box) } else {
                for s in p.strips {
                    fill(CGRect(x: box.minX + s.minX * box.width, y: box.minY + s.minY * box.height,
                                width: s.width * box.width, height: s.height * box.height))
                }
            }
        }
        return map
    }

    private func step(_ p: inout Person, _ t: Double, _ amount: Double, _ calm: Bool) {
        if t >= p.to || p.to - t > 6 * max(0.2, p.on ? amount : 1 - amount) { // the second case: the dial was moved
            p.on.toggle(); p.from = t
            p.to = t + max(0.12, 3.4 * (p.on ? amount : 1 - amount) * rnd(0.4, 1.6))
        }
        guard t >= p.tick else { return }
        p.tick = t + (calm ? 0.4 : rnd(0.05, 0.13))
        let edge = min(t - p.from, p.to - t) < 0.28 && !calm
        if p.on { p.cover = edge ? [0.15, 0.35, 0.6, 1].randomElement()! : (rnd(0, 1) < 0.1 ? 0.65 : 1) }
        else { p.cover = rnd(0, 1) < 0.07 ? 0.12 : 0 }
        p.strips = p.cover > 0 && p.cover < 1 ? strips(p.cover) : []
    }

    /// Uneven strips; each one is there or not.
    private func strips(_ cover: Double) -> [CGRect] {
        var out: [CGRect] = [], y = 0.0
        while y < 1 {
            let e = min(1, y + rnd(0.02, 0.16) + 0.004)
            if rnd(0, 1) < cover { out.append(CGRect(x: rnd(0, 1) < 0.3 ? rnd(-0.12, 0.12) : 0, y: y, width: 1, height: e - y)) }
            y = e
        }
        return out
    }

    private func fill(_ r: CGRect) {
        let w = Self.width, h = Self.height
        let x0 = max(0, Int((r.minX * Double(w)).rounded())), x1 = min(w, Int((r.maxX * Double(w)).rounded()))
        let top = Int((r.minY * Double(h)).rounded()), y0 = max(0, top), y1 = min(h, max(Int((r.maxY * Double(h)).rounded()), top + 1))
        guard x1 > x0, y1 > y0 else { return }
        for y in y0..<y1 { for x in x0..<x1 { map[y * w + x] = 255 } }
    }
}
