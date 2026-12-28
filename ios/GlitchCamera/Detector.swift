import CoreML
import Vision

/// Finds people with YOLOX-S (Megvii, Apache License 2.0), converted by ios/tools/convert.py.
/// It knows 80 kinds of things, so a laptop is a laptop and not "perhaps a person".
final class Detector {
    private let models: [URL] // for upright and for wide pictures
    private var requests: [Bool: VNCoreMLRequest] = [:]
    private(set) var failed = false

    init?(tall: URL? = Bundle.main.url(forResource: "People", withExtension: "mlmodelc"), wide: URL? = Bundle.main.url(forResource: "PeopleWide", withExtension: "mlmodelc")) {
        guard let tall, let wide else { return nil }
        models = [tall, wide]
    }

    /// Loaded when it is first needed: most phones only ever need the upright one.
    private func request(_ wide: Bool) -> VNCoreMLRequest? {
        if let r = requests[wide] { return r }
        let c = MLModelConfiguration(); c.computeUnits = .all
        guard !failed, let model = try? MLModel(contentsOf: models[wide ? 1 : 0], configuration: c), let vision = try? VNCoreMLModel(for: model) else { failed = true; return nil }
        let r = VNCoreMLRequest(model: vision); r.imageCropAndScaleOption = .scaleFill; requests[wide] = r
        return r
    }

    /// Rectangles 0...1, y downwards.
    func people(in frame: CVPixelBuffer) -> [CGRect] {
        find(VNImageRequestHandler(cvPixelBuffer: frame, orientation: .up), wide: CVPixelBufferGetWidth(frame) > CVPixelBufferGetHeight(frame)).map { $0.box }
    }

    func find(_ picture: VNImageRequestHandler, wide: Bool) -> [(box: CGRect, score: Float)] {
        guard let request = request(wide) else { return [] }
        try? picture.perform([request])
        guard let out = (request.results?.first as? VNCoreMLFeatureValueObservation)?.featureValue.multiArrayValue, out.dataType == .float32, out.shape.count == 2 else { return [] }
        var found: [(box: CGRect, score: Float)] = []
        let rows = out.shape[0].intValue, step = out.strides[0].intValue, next = out.strides[1].intValue
        out.withUnsafeBufferPointer(ofType: Float.self) { p in
            for i in 0..<rows {
                let r = i * step, score = p[r + 4 * next]
                guard score > 0.4, score > p[r + 5 * next] else { continue } // surely a person, and nothing else more likely
                let w = CGFloat(p[r + 2 * next]), h = CGFloat(p[r + 3 * next])
                found.append((CGRect(x: CGFloat(p[r]) - w / 2, y: CGFloat(p[r + next]) - h / 2, width: w, height: h), score))
            }
        }
        var kept: [(box: CGRect, score: Float)] = []
        for f in found.sorted(by: { $0.score > $1.score }) where kept.count < 60 {
            let double = kept.contains { k in
                let both = k.box.intersection(f.box); guard !both.isNull else { return false }
                let a = both.width * both.height
                return a / (k.box.width * k.box.height + f.box.width * f.box.height - a) > 0.55
            }
            if !double { kept.append(f) }
        }
        let all = CGRect(x: 0, y: 0, width: 1, height: 1)
        return kept.compactMap { k in
            let b = k.box.insetBy(dx: -k.box.width * 0.03, dy: -k.box.height * 0.02).intersection(all)
            return b.isNull ? nil : (b, k.score)
        }
    }
}
