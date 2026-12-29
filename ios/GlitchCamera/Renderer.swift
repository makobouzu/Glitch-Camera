import CoreImage
import Metal
import QuartzCore
import UIKit

/// Draws the camera picture with the glitch into a pixel buffer that can be shown, recorded and saved. Used on one queue only.
final class Renderer {
    private(set) var size = CGSize.zero // of the picture: upright or wide, 16:9 or 4:3
    struct Uniforms {
        var aspect: Float
        var time: Float
        var noise: Float
        var size: Float
        var res: SIMD2<Float>
        var look: Int32
        var pad: Int32 = 0
    }

    let device: MTLDevice
    private let commands: MTLCommandQueue
    private var cache: CVMetalTextureCache!
    private var pool: CVPixelBufferPool?
    private let hole, glitch, comp, grade, copy: MTLRenderPipelineState
    private let mask: MTLTexture
    private var holes, mixed: MTLTexture!, pieces: [MTLTexture] = []
    private let images = CIContext()

    init?() {
        guard let device = MTLCreateSystemDefaultDevice(), let commands = device.makeCommandQueue(), let library = device.makeDefaultLibrary() else { return nil }
        self.device = device; self.commands = commands
        func pipe(_ name: String) -> MTLRenderPipelineState? {
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = library.makeFunction(name: "full"); d.fragmentFunction = library.makeFunction(name: name)
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            return try? device.makeRenderPipelineState(descriptor: d)
        }
        guard let a = pipe("hole"), let b = pipe("glitch"), let c = pipe("comp"), let d = pipe("grade"), let e = pipe("copy"),
              let m = Self.texture(device, Flicker.width, Flicker.height, .rg8Unorm, .shaderRead) else { return nil }
        hole = a; glitch = b; comp = c; grade = d; copy = e; mask = m
        CVMetalTextureCacheCreate(nil, nil, device, nil, &cache)
        guard cache != nil else { return nil }
    }

    private static func texture(_ device: MTLDevice, _ w: Int, _ h: Int, _ format: MTLPixelFormat = .bgra8Unorm, mips: Bool = false, _ usage: MTLTextureUsage = [.renderTarget, .shaderRead]) -> MTLTexture? {
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: w, height: h, mipmapped: mips); d.usage = usage
        return device.makeTexture(descriptor: d)
    }

    /// The camera turned or changed its shape.
    func resize(_ W: Int, _ H: Int) -> Bool {
        if size.width == CGFloat(W), size.height == CGFloat(H) { return true }
        guard let h = Self.texture(device, W / 4, H / 4, mips: true), let g0 = Self.texture(device, W * 2 / 3, H * 2 / 3),
              let g1 = Self.texture(device, W * 2 / 3, H * 2 / 3), let x = Self.texture(device, W, H, mips: true) else { return false }
        var made: CVPixelBufferPool?
        CVPixelBufferPoolCreate(nil, nil, [kCVPixelBufferPixelFormatTypeKey: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey: W, kCVPixelBufferHeightKey: H,
                                           kCVPixelBufferMetalCompatibilityKey: true, kCVPixelBufferIOSurfacePropertiesKey: [:] as CFDictionary] as CFDictionary, &made)
        guard let made else { return false }
        holes = h; pieces = [g0, g1]; mixed = x; pool = made; size = CGSize(width: W, height: H)
        CVMetalTextureCacheFlush(cache, 0)
        return true
    }

    private func wrap(_ buffer: CVPixelBuffer) -> (CVMetalTexture, MTLTexture)? {
        var t: CVMetalTexture?
        CVMetalTextureCacheCreateTextureFromImage(nil, cache, buffer, nil, .bgra8Unorm, CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer), 0, &t)
        guard let t, let m = CVMetalTextureGetTexture(t) else { return nil }
        return (t, m)
    }

    private func pass(_ b: MTLCommandBuffer, _ pipeline: MTLRenderPipelineState, to target: MTLTexture, _ textures: [MTLTexture], _ uniforms: Uniforms? = nil) {
        let d = MTLRenderPassDescriptor()
        d.colorAttachments[0].texture = target; d.colorAttachments[0].loadAction = .dontCare; d.colorAttachments[0].storeAction = .store
        guard let e = b.makeRenderCommandEncoder(descriptor: d) else { return }
        e.setRenderPipelineState(pipeline)
        for (i, t) in textures.enumerated() { e.setFragmentTexture(t, index: i) }
        if var u = uniforms { e.setFragmentBytes(&u, length: MemoryLayout<Uniforms>.stride, index: 0) }
        e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3); e.endEncoding()
    }

    private func mip(_ b: MTLCommandBuffer, _ t: MTLTexture) {
        guard let e = b.makeBlitCommandEncoder() else { return }
        e.generateMipmaps(for: t); e.endEncoding()
    }

    private func uniforms(_ time: Double, _ target: MTLTexture, _ look: Int, noise: Double = 0.85) -> Uniforms {
        Uniforms(aspect: Float(size.width / size.height), time: Float(time), noise: Float(noise), size: 0.45, res: [Float(target.width), Float(target.height)], look: Int32(look))
    }

    func render(_ frame: CVPixelBuffer, map: [UInt8], time: Double, look: Int, noise: Double, to layer: CAMetalLayer?) -> CVPixelBuffer? {
        guard resize(CVPixelBufferGetWidth(frame), CVPixelBufferGetHeight(frame)), let pool else { return nil }
        var made: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
        guard let made, let (keepIn, source) = wrap(frame), let (keepOut, out) = wrap(made), let b = commands.makeCommandBuffer() else { return nil }
        map.withUnsafeBytes { mask.replace(region: MTLRegionMake2D(0, 0, Flicker.width, Flicker.height), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: Flicker.width * 2) }
        pass(b, hole, to: holes, [source, mask]); mip(b, holes)
        pass(b, glitch, to: pieces[1], [source, mask, holes, pieces[0]], uniforms(time, pieces[1], look, noise: noise)); pieces.swapAt(0, 1)
        pass(b, comp, to: mixed, [source, pieces[0]]); mip(b, mixed)
        pass(b, grade, to: out, [mixed, mask], uniforms(time, out, look))
        if let layer, layer.drawableSize.width > 1, let drawable = layer.nextDrawable() {
            pass(b, copy, to: drawable.texture, [out]); b.present(drawable)
        }
        b.commit(); b.waitUntilCompleted()
        return withExtendedLifetime((keepIn, keepOut)) { b.status == .completed ? made : nil }
    }

    /// The last picture in every colour, for the colour tray.
    func swatches(time: Double, count: Int) -> [UIImage] {
        guard let pool else { return [] }
        return (0..<count).compactMap { look in
            var made: CVPixelBuffer?
            CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
            guard let made, let (keep, out) = wrap(made), let b = commands.makeCommandBuffer() else { return nil }
            pass(b, grade, to: out, [mixed, mask], uniforms(time, out, look)); b.commit(); b.waitUntilCompleted()
            return withExtendedLifetime(keep) { thumbnail(made) }
        }
    }

    func thumbnail(_ buffer: CVPixelBuffer) -> UIImage? { // a square from the middle
        let i = CIImage(cvPixelBuffer: buffer), k = 240 / min(i.extent.width, i.extent.height)
        let small = i.transformed(by: CGAffineTransform(scaleX: k, y: k))
        return images.createCGImage(small, from: CGRect(x: (small.extent.width - 240) / 2, y: (small.extent.height - 240) / 2, width: 240, height: 240)).map { UIImage(cgImage: $0) }
    }

    func jpeg(_ buffer: CVPixelBuffer) -> Data? {
        images.jpegRepresentation(of: CIImage(cvPixelBuffer: buffer), colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!,
                                  options: [CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String): 0.95])
    }
}
