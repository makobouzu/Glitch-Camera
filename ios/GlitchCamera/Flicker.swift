import CoreGraphics

/// The glitch comes and goes. Every person has a clock of their own; between "clear" and "broken" the rectangle stutters in strips.
/// Rectangles are 0...1 with y downwards.
final class Flicker {
    private struct Person {
        var box: CGRect
        let number: UInt8 // the shader makes a noise of its own from it
        var seen: Double
        var on: Bool = true
        var hits: Int = 1
        var from: Double
        var to: Double
        var tick: Double = 0
        var cover: Double = 1
        var strips: [CGRect] = []

        init(box: CGRect, number: UInt8, seen: Double, from: Double, to: Double) {
            self.box = box; self.number = number; self.seen = seen; self.from = from; self.to = to
        }
    }
    private var people: [Person] = []
    static let width = 240, height = 240
    private var map = [UInt8](repeating: 0, count: width * height * 2)
    private var near = [Float](repeating: 9, count: width * height)

    private func rnd(_ a: Double, _ b: Double) -> Double { .random(in: a...b) }

    private func gap(_ a: CGRect, _ b: CGRect) -> Double {
        let size = max(0.04, (a.width + a.height + b.width + b.height) / 4)
        return hypot(a.midX - b.midX, a.midY - b.midY) / size
    }

    private func number() -> UInt8 {
        while true { let n = UInt8.random(in: 1...254); if !people.contains(where: { $0.number == n }) { return n } }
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
                people.append(Person(box: box, number: number(), seen: t, from: t, to: t + rnd(0.9, 1.8)))
            }
        }
        people.removeAll { t - $0.seen > 2 } // whoever comes back soon goes on where they were
    }

    /// amount 0: nobody is glitched. 1: always. Between: that share of the time, coming and going.
    /// grow: how far the rectangle reaches beyond the person.
    /// shape, noise: of the picture, for how far torn rows and drips can leave the rectangle.
    /// Two bytes a point: glitched or not, and the number of the person it belongs to.
    func draw(at t: Double, amount: Double, grow: Double, calm: Bool, shape: Double, noise: Double) -> [UInt8] {
        for i in map.indices { map[i] = 0 }
        for i in near.indices { near[i] = 9 }
        var shown: [(number: UInt8, box: CGRect, parts: [CGRect])] = []
        level = 0
        guard amount > 0.015 else { return map }
        for i in people.indices where t - people[i].seen <= 0.35 && people[i].hits > 2 { // one missed frame is not a disappearance, one frame alone is not yet a person
            let box = people[i].box.insetBy(dx: -people[i].box.width * grow, dy: -people[i].box.height * grow * 0.6)
            if amount > 0.985 { shown.append((people[i].number, box, [box])); level = 1; continue }
            step(&people[i], t, amount, calm)
            let p = people[i]
            level = max(level, p.cover)
            if p.cover == 1 { shown.append((p.number, box, [box])) } else if p.cover > 0 {
                shown.append((p.number, box, p.strips.map { s in
                    CGRect(x: box.minX + s.minX * box.width, y: box.minY + s.minY * box.height, width: s.width * box.width, height: s.height * box.height)
                }))
            }
        }
        shown.sort { $0.box.width * $0.box.height > $1.box.width * $1.box.height } // the small, far ones on top, or a large one would swallow them
        for s in shown { claim(s.number, s.box, 0.15 * noise / shape + 0.02, 0.16 * noise + 0.02, shape) }
        for s in shown { for r in s.parts { fill(s.number, r) } }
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

    /// Around a rectangle each point belongs to the person nearest to it.
    private func claim(_ n: UInt8, _ r: CGRect, _ dx: Double, _ dy: Double, _ shape: Double) {
        let w = Self.width, h = Self.height
        let x0 = max(0, Int(((r.minX - dx) * Double(w)).rounded(.down))), x1 = min(w, Int(((r.maxX + dx) * Double(w)).rounded(.up)))
        let y0 = max(0, Int((r.minY * Double(h)).rounded(.down)) - 1), y1 = min(h, Int(((r.maxY + dy) * Double(h)).rounded(.up)))
        guard x1 > x0, y1 > y0 else { return }
        let left = Float(r.minX), right = Float(r.maxX), top = Float(r.minY), bottom = Float(r.maxY), k = Float(shape)
        for y in y0..<y1 {
            let v = (Float(y) + 0.5) / Float(h), e = max(0, top - v, v - bottom)
            for x in x0..<x1 {
                let u = (Float(x) + 0.5) / Float(w), d = e + max(0, left - u, u - right) * k, i = y * w + x
                if d < near[i] { near[i] = d; map[i * 2 + 1] = n }
            }
        }
    }

    private func fill(_ n: UInt8, _ r: CGRect) {
        let w = Self.width, h = Self.height
        let x0 = max(0, Int((r.minX * Double(w)).rounded())), x1 = min(w, Int((r.maxX * Double(w)).rounded()))
        let top = Int((r.minY * Double(h)).rounded()), y0 = max(0, top), y1 = min(h, max(Int((r.maxY * Double(h)).rounded()), top + 1))
        guard x1 > x0, y1 > y0 else { return }
        for y in y0..<y1 { for x in x0..<x1 { let i = (y * w + x) * 2; map[i] = 255; map[i + 1] = n } }
    }
}
