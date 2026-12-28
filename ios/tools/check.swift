// Runs the app's own Detector on photos: an upright street and a wide one. swiftc ../GlitchCamera/Detector.swift check.swift
import Foundation
import Vision
@main struct Check {
    static func main() {
        let a = CommandLine.arguments
        guard let d = Detector(tall: URL(fileURLWithPath: a[1]), wide: URL(fileURLWithPath: a[2])) else { exit(1) }
        for (f, wide, least) in [(a[3], false, 3), (a[4], true, 2)] {
            let u = URL(fileURLWithPath: f); var found = d.find(VNImageRequestHandler(url: u), wide: wide)
            if d.failed { print("::error::the model did not load"); exit(1) }
            let t = Date(); for _ in 0..<20 { found = d.find(VNImageRequestHandler(url: u), wide: wide) }
            print("::notice::\(u.lastPathComponent): \(found.count) people,", found.map { String(format: "%.2f at %.2f,%.2f %.2fx%.2f", $0.score, $0.box.minX, $0.box.minY, $0.box.width, $0.box.height) }.joined(separator: "; "), String(format: "%.0f ms", Date().timeIntervalSince(t) * 50))
            if found.count < least { print("::error::people are missing in \(f)"); exit(1) }
        }
    }
}
