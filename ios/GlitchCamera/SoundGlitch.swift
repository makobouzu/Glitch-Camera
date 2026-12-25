import AVFoundation

/// The microphone, broken at the same moments as the picture. Ported from public/sound.js.
/// The same kinds of damage as in the image: a held line, lost data, torn pieces, a dead signal. Used on the camera queue only.
final class SoundGlitch {
    private enum Kind { case whole, held, crushed, torn, nothing, dead }
    private var rate = 0.0, ring: [Float] = [], w = 0, left = 0, kind = Kind.whole, gain: Float = 0, out: Float = 0
    private var grain = 1, start = 0, i = 0, hold = 0, holdFor = 3, bits = 3, held: Float = 0, speed = 1.0, pitch = 100.0, phase = 0.0
    var level = 0.0 { didSet { if oldValue <= 0.02, level > 0.02 { left = 0 } } }

    /// Changes the samples in place.
    func run(_ sample: CMSampleBuffer) {
        guard let format = CMSampleBufferGetFormatDescription(sample), let d = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee,
              d.mFormatID == kAudioFormatLinearPCM, let block = CMSampleBufferGetDataBuffer(sample) else { return }
        var size = 0, raw: UnsafeMutablePointer<CChar>?
        guard CMBlockBufferGetDataPointer(block, atOffset: 0, lengthAtOffsetOut: nil, totalLengthOut: &size, dataPointerOut: &raw) == noErr, let raw,
              CMBlockBufferIsRangeContiguous(block, atOffset: 0, length: size) else { return }
        if rate != d.mSampleRate { rate = d.mSampleRate; ring = [Float](repeating: 0, count: Int(rate * 1.2)); w = 0; left = 0 }
        let channels = max(1, Int(d.mFormatFlags & kAudioFormatFlagIsNonInterleaved == 0 ? d.mChannelsPerFrame : 1))
        if d.mFormatFlags & kAudioFormatFlagIsFloat != 0, d.mBitsPerChannel == 32 {
            raw.withMemoryRebound(to: Float.self, capacity: size / 4) { p in
                for f in 0..<(size / 4 / channels) { let y = next(p[f * channels]); for c in 0..<channels { p[f * channels + c] = y } }
            }
        } else if d.mBitsPerChannel == 16 {
            raw.withMemoryRebound(to: Int16.self, capacity: size / 2) { p in
                for f in 0..<(size / 2 / channels) { let y = Int16(next(Float(p[f * channels]) / 32768) * 32767); for c in 0..<channels { p[f * channels + c] = y } }
            }
        }
    }

    private func rnd() -> Double { .random(in: 0..<1) }

    /// The next piece, 40 to 260 ms.
    private func pick() {
        let ms = rate / 1000, k = rnd()
        left = Int((40 + 220 * rnd() * rnd()) * ms / (1 + 0.5 * max(0, level - 0.6)))
        kind = rnd() > 0.30 + 0.75 * level ? .whole : k < 0.40 ? .held : k < 0.66 ? .crushed : k < 0.84 ? .torn : k < 0.93 ? .nothing : .dead
        grain = max(130, Int((kind == .held ? 9 + 70 * rnd() * rnd() : 60 + 120 * rnd()) * ms))
        start = w - grain - 1; i = 0
        holdFor = 3 + Int((6 + 34 * level) * rnd()); bits = 2 + Int(4 * rnd())
        speed = [-1, 0.5, 2, -2].randomElement()!; pitch = 60 * pow(2, rnd() * 5)
    }

    private func at(_ p: Double) -> Float {
        let n = ring.count, a = Int(floor(p)), f = Float(p - floor(p)), j = ((a % n) + n) % n
        return ring[j] * (1 - f) + ring[(j + 1) % n] * f
    }

    private func next(_ x: Float) -> Float {
        ring[w % ring.count] = x; w += 1
        if level > 0.02, left <= 0 { pick() }
        let on = level > 0.02 && kind != .whole
        var y = x
        if on {
            let n = i % grain; i += 1
            switch kind {
            case .held: y = at(Double(start + n)) * min(1, Float(n) / 60, Float(grain - n) / 60)
            case .crushed:
                hold -= 1
                if hold < 0 { hold = holdFor; let q = Float(1 << bits); held = (x * q * 2.2).rounded() / q }
                y = held
            case .torn: y = at(Double(start + (speed < 0 ? grain : 0)) + (Double(i) * speed).truncatingRemainder(dividingBy: Double(grain))) * min(1, Float(n) / 90)
            case .nothing: y = 0
            case .dead: phase += pitch / rate; y = (phase.truncatingRemainder(dividingBy: 1) < 0.5 ? 0.10 : -0.10) + x * 0.35
            case .whole: break
            }
            y += Float((rnd() - 0.5) * 0.035 * level)
            if rnd() < 0.0006 * level { y += Float(rnd() - 0.5) * 0.9 }
        }
        left -= 1
        gain += ((on ? 1 : 0) - gain) * 0.02 // no hard click between whole and broken
        y = on ? x * (1 - gain) + y * gain : x
        out += (y - out) * 0.85
        return max(-0.92, min(0.92, out))
    }
}
