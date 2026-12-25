import CoreML
import Vision

/// Finds people with YOLOX-S (Megvii, Apache License 2.0), converted by ios/tools/convert.py.
/// It knows 80 kinds of things, so a laptop is a laptop and not "perhaps a person".
final class Detector {
    private let request: VNCoreMLRequest

    init?(model url: URL? = Bundle.main.url(forResource: "People", withExtension: "mlmodelc")) {
        let c = MLModelConfiguration(); c.computeUnits = .all
        guard let url, let model = try? MLModel(contentsOf: url, configuration: c), let vision = try? VNCoreMLModel(for: model) else { return nil }
        request = VNCoreMLRequest(model: vision); request.imageCropAndScaleOption = .scaleFill
    }

    /// Rectangles 0...1, y downwards.
    func people(in frame: CVPixelBuffer) -> [CGRect] {
        find(VNImageRequestHandler(cvPixelBuffer: frame, orientation: .up)).map { $0.box }
    }

    func find(_ picture: VNImageRequestHandler) -> [(box: CGRect, score: Float)] {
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
