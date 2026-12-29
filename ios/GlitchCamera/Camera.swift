import AVFoundation
import Photos
import SwiftUI

struct Shot: Identifiable, Equatable {
    let id: UUID
    let url: URL
    let thumbnail: UIImage
    let movie: Bool
    let time: Date

    init(url: URL, thumbnail: UIImage, movie: Bool) {
        self.id = UUID(); self.url = url; self.thumbnail = thumbnail; self.movie = movie; self.time = Date()
    }
}

/// The camera and everything behind it. Published values change on the main thread; frames are handled on `queue`.
final class Camera: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {
    enum Problem { case denied, missing, notSaved, full, broken }

    @Published var movie = false { didSet { sync() } }
    @Published var sound = UserDefaults.standard.object(forKey: "sound") as? Bool ?? true { didSet { UserDefaults.standard.set(sound, forKey: "sound"); sync() } }
    @Published var amount = UserDefaults.standard.object(forKey: "level") as? Double ?? 0.5 { didSet { UserDefaults.standard.set(amount, forKey: "level"); share() } }
    @Published var look = UserDefaults.standard.object(forKey: "look") as? Int ?? 1 { didSet { UserDefaults.standard.set(look, forKey: "look"); share() } }
    @Published private(set) var live = false
    @Published private(set) var recording: Date?
    @Published private(set) var shots: [Shot] = []
    @Published private(set) var swatches: [UIImage] = []
    @Published private(set) var alone = false // nobody in the picture for a while
    @Published private(set) var shape = CGSize(width: 1080, height: 1920) // of the picture
    @Published var problem: Problem?

    let layer = CAMetalLayer()
    private let session = AVCaptureSession(), queue = DispatchQueue(label: "camera", qos: .userInteractive), setup = DispatchQueue(label: "setup")
    private let renderer = Renderer(), detector = Detector(), flicker = Flicker(), noise = SoundGlitch()
    private var input, microphone: AVCaptureDeviceInput?
    private let pictures = AVCaptureVideoDataOutput(), voice = AVCaptureAudioDataOutput()
    private var front = false, base: CGFloat = 1, near: CGFloat = 1, ready = false
    // used on `setup`: a square-ish screen (iPad, an unfolded iPhone) gets the 4:3 picture; while a video is recorded nothing turns or changes shape
    private var broad = false, held = false, angle: CGFloat = 90
    // used on the main thread
    private var lensNow: AVCaptureDevice?, level: AVCaptureDevice.RotationCoordinator?, watch: NSKeyValueObservation?
    // used on `queue`
    private var settings = (amount: 0.5, look: 1), recorder: Recorder?, last: CVPixelBuffer?, first = true, lonely = 0.0, clock = 0.0, before = 0.0, said = false, seen = CGSize.zero
    private let calm = UIAccessibility.isReduceMotionEnabled
    #if targetEnvironment(simulator)
    private var demo: DispatchSourceTimer?, scene: CVPixelBuffer?
    #endif

    override init() {
        super.init()
        if detector == nil || renderer == nil { problem = .broken }
        layer.device = renderer?.device; layer.pixelFormat = .bgra8Unorm; layer.framebufferOnly = true; layer.isOpaque = true
        share()
    }

    private func share() { let s = (amount, look); queue.async { self.settings = s } }

    // MARK: session

    func run() {
        #if targetEnvironment(simulator)
        runDemo()
        #else
        AVCaptureDevice.requestAccess(for: .video) { ok in
            guard ok else { return DispatchQueue.main.async { self.problem = .denied } }
            self.setup.async {
                if !self.ready { self.configure() }
                if self.ready, !self.session.isRunning { self.session.startRunning() }
            }
        }
        #endif
    }

    func pause() {
        stopRecording()
        setup.async { if self.session.isRunning { self.session.stopRunning() } }
    }

    private func configure() {
        session.beginConfiguration(); defer { session.commitConfiguration() }
        session.sessionPreset = .hd1920x1080
        pictures.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        pictures.alwaysDiscardsLateVideoFrames = true
        pictures.setSampleBufferDelegate(self, queue: queue); voice.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddOutput(pictures) else { return DispatchQueue.main.async { self.problem = .missing } }
        session.addOutput(pictures)
        if session.isMultitaskingCameraAccessSupported { session.isMultitaskingCameraAccessEnabled = true } // beside another app on the iPad
        ready = lens()
        if !ready { DispatchQueue.main.async { self.problem = .missing } }
    }

    /// Chooses the back or front camera. At the back this is all lenses as one, so a pinch goes from 0.5x upwards.
    private func lens() -> Bool {
        // On an iPhone that folds, this search is what finds the front camera that follows the screen in use.
        let kinds: [AVCaptureDevice.DeviceType] = front ? [.builtInTrueDepthCamera, .builtInWideAngleCamera, .builtInUltraWideCamera] : [.builtInTripleCamera, .builtInDualWideCamera, .builtInDualCamera, .builtInWideAngleCamera]
        let found = AVCaptureDevice.DiscoverySession(deviceTypes: kinds, mediaType: .video, position: front ? .front : .back).devices
        guard let device = kinds.lazy.compactMap({ k in found.first { $0.deviceType == k } }).first ?? found.first,
              let next = try? AVCaptureDeviceInput(device: device) else { return false }
        let old = input
        if let old { session.removeInput(old) }
        session.sessionPreset = .hd1920x1080
        guard session.canAddInput(next) else { if let old { session.addInput(old) }; return false }
        session.addInput(next); input = next
        let wide = [.builtInTripleCamera, .builtInDualWideCamera].contains(device.deviceType)
        base = wide ? CGFloat(truncating: device.virtualDeviceSwitchOverVideoZoomFactors.first ?? 1) : 1
        near = base; reshape()
        if let c = pictures.connection(with: .video), c.isVideoMirroringSupported { c.automaticallyAdjustsVideoMirroring = false; c.isVideoMirrored = front }
        turn()
        DispatchQueue.main.async { self.lensNow = device; self.follow() }
        return true
    }

    /// 16:9 or 4:3, whichever leaves less of the screen black. Within beginConfiguration.
    private func reshape() {
        guard let d = input?.device else { return }
        let square = broad ? d.formats.filter { f in
            let s = CMVideoFormatDescriptionGetDimensions(f.formatDescription)
            return s.width == 1920 && s.height == 1440 && CMFormatDescriptionGetMediaSubType(f.formatDescription) == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange
                && f.videoSupportedFrameRateRanges.contains { $0.minFrameRate <= 30 && $0.maxFrameRate >= 30 }
        }.max { $0.videoFieldOfView < $1.videoFieldOfView } : nil
        if square == nil, session.sessionPreset != .hd1920x1080, session.canSetSessionPreset(.hd1920x1080) { session.sessionPreset = .hd1920x1080 }
        guard (try? d.lockForConfiguration()) != nil else { return }
        if let square { session.sessionPreset = .inputPriority; d.activeFormat = square }
        d.videoZoomFactor = min(max(near, d.minAvailableVideoZoomFactor), d.maxAvailableVideoZoomFactor)
        d.activeVideoMinFrameDuration = CMTime(value: 1, timescale: 30); d.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 30)
        d.unlockForConfiguration()
    }

    /// Keeps the picture upright however the screen is turned.
    private func turn() {
        guard !held, let c = pictures.connection(with: .video), c.isVideoRotationAngleSupported(angle), c.videoRotationAngle != angle else { return }
        c.videoRotationAngle = angle
    }

    /// Main thread. Called when the lens changes and when the picture gets its place in a window: before that nobody knows which way is up.
    func follow() {
        guard let lensNow, layer.superlayer != nil else { return }
        let c = AVCaptureDevice.RotationCoordinator(device: lensNow, previewLayer: layer); level = c
        watch = c.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) { [weak self] c, _ in
            let a = c.videoRotationAngleForHorizonLevelPreview
            self?.setup.async { self?.angle = a; self?.turn() }
        }
    }

    /// The size of the window, now and whenever it is resized, turned or unfolded.
    func fit(_ size: CGSize) {
        guard size.width > 1, size.height > 1 else { return }
        #if targetEnvironment(simulator)
        paint(size)
        #else
        let square = min(size.width, size.height) / max(size.width, size.height) > 0.62
        setup.async {
            guard square != self.broad else { return }
            self.broad = square
            if self.ready, !self.held { self.session.beginConfiguration(); self.reshape(); self.session.commitConfiguration(); self.turn() }
        }
        #endif
    }

    private func hold(_ on: Bool) {
        setup.async {
            self.held = on
            guard !on, self.ready else { return }
            self.session.beginConfiguration(); self.reshape(); self.session.commitConfiguration(); self.turn()
        }
    }

    func flip() {
        setup.async {
            guard self.ready else { return }
            self.session.beginConfiguration(); self.front.toggle()
            if !self.lens() { self.front.toggle(); _ = self.lens() }
            self.session.commitConfiguration(); self.queue.async { self.flicker.reset() }
        }
    }

    /// Zoom as people read it: 1 is the normal lens. Returns what the camera can do.
    func zoom(_ x: CGFloat, _ done: @escaping (CGFloat) -> Void) {
        setup.async {
            guard let d = self.input?.device, (try? d.lockForConfiguration()) != nil else { return }
            d.videoZoomFactor = min(max(x * self.base, d.minAvailableVideoZoomFactor), min(d.maxAvailableVideoZoomFactor, 8 * self.base))
            self.near = d.videoZoomFactor; let now = self.near / self.base; d.unlockForConfiguration()
            DispatchQueue.main.async { done(now) }
        }
    }

    /// The microphone is only connected while it is needed: in video mode, with sound on.
    private func sync() {
        #if !targetEnvironment(simulator)
        let want = movie && sound
        let apply = { (on: Bool) in self.setup.async {
            guard self.ready, on != (self.microphone != nil) else { return }
            self.session.beginConfiguration(); defer { self.session.commitConfiguration() }
            if on, let d = AVCaptureDevice.default(for: .audio), let i = try? AVCaptureDeviceInput(device: d), self.session.canAddInput(i), self.session.canAddOutput(self.voice) {
                self.session.addInput(i); self.session.addOutput(self.voice); self.microphone = i
            } else if let m = self.microphone { self.session.removeInput(m); self.session.removeOutput(self.voice); self.microphone = nil }
        } }
        if want {
            AVCaptureDevice.requestAccess(for: .audio) { ok in ok ? apply(true) : DispatchQueue.main.async { self.sound = false } }
        } else { apply(false) }
        #endif
    }

    // MARK: frames

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        if output === voice {
            if let recorder { noise.run(sample); recorder.add(sound: sample) }
            return
        }
        guard let frame = CMSampleBufferGetImageBuffer(sample) else { return }
        autoreleasepool { show(frame, detector?.people(in: frame) ?? [], CMSampleBufferGetPresentationTimeStamp(sample)) }
        if first, detector?.failed == true { DispatchQueue.main.async { if self.problem == nil { self.problem = .broken } } }
    }

    /// Every frame is shown together with its own detection, so nobody slips out of the glitch.
    private func show(_ frame: CVPixelBuffer, _ boxes: [CGRect], _ time: CMTime) {
        let t = time.seconds, size = CGSize(width: CVPixelBufferGetWidth(frame), height: CVPixelBufferGetHeight(frame))
        if size != seen { seen = size; flicker.reset(); DispatchQueue.main.async { self.shape = size } }
        if before == 0 { lonely = t }
        // Up to the middle of the dial the glitch comes more and more often (95% of the time at 50). From there on it also gets wilder.
        let v = settings.amount, wild = max(0, v * 2 - 1), share = v <= 0.5 ? v * 1.9 : min(1, 0.95 + wild * 0.1)
        clock += min(0.1, max(0, t - before)) * (calm ? 0.3 : 1 + 0.6 * wild); before = t
        if clock > 3600 { clock = 0 }
        flicker.update(boxes, at: t)
        let map = flicker.draw(at: t, amount: share, grow: wild * 0.16, calm: calm, shape: Double(size.width / size.height), noise: 0.85 + 0.75 * wild)
        noise.level = flicker.level * (0.35 + 0.65 * v)
        guard let picture = renderer?.render(frame, map: map, time: clock, look: settings.look, noise: 0.85 + 0.75 * wild, to: layer) else { return }
        last = picture; if recorder?.size == size { recorder?.add(picture, at: time) }
        if !boxes.isEmpty { lonely = t }
        let none = t - lonely > 3
        if first || none != said { first = false; said = none; DispatchQueue.main.async { self.live = true; self.alone = none } }
    }

    func refreshSwatches() {
        queue.async {
            guard self.last != nil, let s = self.renderer?.swatches(time: 1, count: 4), s.count == 4 else { return }
            DispatchQueue.main.async { self.swatches = s }
        }
    }

    // MARK: shots

    func shoot() {
        queue.async {
            guard let picture = self.last, let data = self.renderer?.jpeg(picture), let thumb = self.renderer?.thumbnail(picture) else { return }
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("glitch_\(UUID().uuidString).jpg")
            do { try data.write(to: url) } catch { return DispatchQueue.main.async { self.problem = .full } }
            self.keep(Shot(url: url, thumbnail: thumb, movie: false))
        }
    }

    func startRecording() {
        guard recording == nil, live else { return }
        let sound = movie && self.sound; recording = Date(); hold(true)
        queue.async {
            do { self.recorder = try Recorder(size: self.renderer?.size ?? self.seen, sound: sound && self.voice.connection(with: .audio) != nil) }
            catch { self.hold(false); DispatchQueue.main.async { self.recording = nil; self.problem = .full } }
        }
    }

    func stopRecording() {
        guard recording != nil else { return }
        recording = nil; hold(false)
        let task = UIApplication.shared.beginBackgroundTask()
        queue.async {
            let end = { DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(task) } }
            guard let r = self.recorder, let picture = self.last, let thumb = self.renderer?.thumbnail(picture) else { return end() }
            self.recorder = nil
            r.finish { url in
                guard let url else { DispatchQueue.main.async { self.problem = .full }; return end() }
                self.keep(Shot(url: url, thumbnail: thumb, movie: true), end)
            }
        }
    }

    /// Straight into the Photos app, as any camera does.
    private func keep(_ shot: Shot, _ done: @escaping () -> Void = {}) {
        DispatchQueue.main.async { self.shots.append(shot) }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else { DispatchQueue.main.async { self.problem = .notSaved }; return done() }
            PHPhotoLibrary.shared().performChanges {
                PHAssetCreationRequest.forAsset().addResource(with: shot.movie ? .video : .photo, fileURL: shot.url, options: nil)
            } completionHandler: { ok, _ in
                if !ok { DispatchQueue.main.async { self.problem = .notSaved } }
                done()
            }
        }
    }

    // MARK: simulator

    #if targetEnvironment(simulator)
    /// The simulator has no camera: the loading picture stands in, with two people at fixed places.
    private func paint(_ window: CGSize) {
        guard let image = UIImage(named: "Poster")?.cgImage else { return }
        let square = min(window.width, window.height) / max(window.width, window.height) > 0.62
        let long = 1920, short = square ? 1440 : 1080, w = window.width > window.height ? long : short, h = window.width > window.height ? short : long
        var made: CVPixelBuffer?
        CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, [kCVPixelBufferMetalCompatibilityKey: true, kCVPixelBufferIOSurfacePropertiesKey: [:] as CFDictionary] as CFDictionary, &made)
        guard let made else { return }
        let source = CIImage(cgImage: image), k = max(CGFloat(w) / source.extent.width, CGFloat(h) / source.extent.height)
        CIContext().render(source.transformed(by: .init(scaleX: k, y: k)), to: made)
        queue.async { self.scene = made }
    }
    private func runDemo() {
        guard demo == nil else { return }
        let t = DispatchSource.makeTimerSource(queue: queue); t.schedule(deadline: .now(), repeating: 1.0 / 15)
        t.setEventHandler { [weak self] in
            guard let self, let scene = self.scene else { return }
            self.show(scene, [CGRect(x: 0.08, y: 0.42, width: 0.34, height: 0.5), CGRect(x: 0.58, y: 0.5, width: 0.3, height: 0.42)], CMClockGetTime(CMClockGetHostTimeClock()))
        }
        t.resume(); demo = t
    }
    #endif
}
