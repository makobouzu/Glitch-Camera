import AVFoundation

/// Writes the finished pictures and the microphone into a movie. Used on the camera queue only.
final class Recorder {
    let url: URL, size: CGSize
    private let writer: AVAssetWriter, video: AVAssetWriterInput, pixels: AVAssetWriterInputPixelBufferAdaptor
    private var audio: AVAssetWriterInput?
    private var started = false

    init(size: CGSize, sound: Bool) throws {
        self.size = size
        url = FileManager.default.temporaryDirectory.appendingPathComponent("glitch_\(UUID().uuidString).mov")
        writer = try AVAssetWriter(outputURL: url, fileType: .mov)
        video = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.hevc, AVVideoWidthKey: size.width, AVVideoHeightKey: size.height,
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 24_000_000], // noise needs bits
        ])
        video.expectsMediaDataInRealTime = true
        pixels = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: nil)
        writer.add(video)
        if sound {
            let a = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: 1, AVSampleRateKey: 44_100, AVEncoderBitRateKey: 128_000])
            a.expectsMediaDataInRealTime = true
            if writer.canAdd(a) { writer.add(a); audio = a }
        }
        guard writer.startWriting() else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
    }

    func add(_ picture: CVPixelBuffer, at time: CMTime) {
        if !started { writer.startSession(atSourceTime: time); started = true }
        if video.isReadyForMoreMediaData { pixels.append(picture, withPresentationTime: time) }
    }

    func add(sound sample: CMSampleBuffer) {
        if started, let audio, audio.isReadyForMoreMediaData { audio.append(sample) }
    }

    func finish(_ done: @escaping (URL?) -> Void) {
        guard started, writer.status == .writing else { writer.cancelWriting(); return done(nil) }
        video.markAsFinished(); audio?.markAsFinished()
        writer.finishWriting { [writer, url] in done(writer.status == .completed ? url : nil) }
    }
}
