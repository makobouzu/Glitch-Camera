// Runs the app's own Detector on a photo of a street: swiftc ../GlitchCamera/Detector.swift check.swift
import Foundation
import Vision
@main struct Check {
    static func main() {
        let a = CommandLine.arguments
        guard let d = Detector(model: URL(fileURLWithPath: a[1])) else { print("::error::the model did not load"); exit(1) }
        for f in a.dropFirst(2) {
            var found = d.find(VNImageRequestHandler(url: URL(fileURLWithPath: f)))
            let t = Date(); for _ in 0..<20 { found = d.find(VNImageRequestHandler(url: URL(fileURLWithPath: f))) }
            print("::notice::\(URL(fileURLWithPath: f).lastPathComponent): \(found.count) people,", found.map { String(format: "%.2f at %.2f,%.2f %.2fx%.2f", $0.score, $0.box.minX, $0.box.minY, $0.box.width, $0.box.height) }.joined(separator: "; "), String(format: "%.0f ms", Date().timeIntervalSince(t) * 50))
            if f.contains("bus"), found.count < 3 { print("::error::people are missing"); exit(1) }
        }
    }
}
