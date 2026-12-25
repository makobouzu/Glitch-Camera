import Vision

/// Finds people with the detectors that are part of iOS. Two of them together: whole people, also far away,
/// and any visible part of a person (legs, an arm, a face close to the lens).
final class Detector {
    private let humans: VNDetectHumanRectanglesRequest = {
        let r = VNDetectHumanRectanglesRequest(); r.upperBodyOnly = false; return r
    }()
    private let shapes: VNGeneratePersonSegmentationRequest = {
        let r = VNGeneratePersonSegmentationRequest(); r.qualityLevel = .fast; r.outputPixelFormat = kCVPixelFormatType_OneComponent8; return r
    }()

    /// Rectangles 0...1, y downwards.
    func people(in frame: CVPixelBuffer) -> [CGRect] {
        try? VNImageRequestHandler(cvPixelBuffer: frame, orientation: .up).perform([humans, shapes])
        var boxes = (humans.results ?? []).filter { $0.confidence > 0.35 }.map {
            CGRect(x: $0.boundingBox.minX, y: 1 - $0.boundingBox.maxY, width: $0.boundingBox.width, height: $0.boundingBox.height)
        }
        if let mask = shapes.results?.first?.pixelBuffer {
            for blob in blobs(mask) {
                let covered = boxes.reduce(0.0) { let i = $1.intersection(blob); return i.isNull ? $0 : $0 + i.width * i.height }
                if covered < 0.55 * blob.width * blob.height { boxes.append(blob) }
            }
        }
        let all = CGRect(x: 0, y: 0, width: 1, height: 1)
        return boxes.map { $0.insetBy(dx: -$0.width * 0.03, dy: -$0.height * 0.02).intersection(all) }.filter { !$0.isNull }
    }

    /// Connected parts of the mask, looked at on a coarse grid.
    private func blobs(_ mask: CVPixelBuffer) -> [CGRect] {
        CVPixelBufferLockBaseAddress(mask, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(mask)?.assumingMemoryBound(to: UInt8.self) else { return [] }
        let mw = CVPixelBufferGetWidth(mask), mh = CVPixelBufferGetHeight(mask), row = CVPixelBufferGetBytesPerRow(mask), w = 72, h = 128
        var on = [Bool](repeating: false, count: w * h)
        for y in 0..<h { for x in 0..<w { on[y * w + x] = base[(y * mh / h + mh / h / 2) * row + x * mw / w + mw / w / 2] > 120 } }
        var out: [CGRect] = [], stack: [Int] = []
        for start in 0..<(w * h) where on[start] {
            var x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0
            on[start] = false; stack = [start]
            while let i = stack.popLast() {
                let x = i % w, y = i / w
                n += 1; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
                for (u, v) in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)] where u >= 0 && u < w && v >= 0 && v < h && on[v * w + u] {
                    on[v * w + u] = false; stack.append(v * w + u)
                }
            }
            if n > 24 { out.append(CGRect(x: Double(x0) / Double(w), y: Double(y0) / Double(h), width: Double(x1 - x0 + 1) / Double(w), height: Double(y1 - y0 + 1) / Double(h))) }
        }
        return out
    }
}
