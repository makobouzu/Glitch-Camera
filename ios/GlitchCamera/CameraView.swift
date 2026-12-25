import SwiftUI

struct Finder: UIViewRepresentable { // the picture itself
    let layer: CAMetalLayer
    final class Plate: UIView {
        var metal: CAMetalLayer?
        override func layoutSubviews() {
            super.layoutSubviews()
            guard let metal, bounds.width > 1 else { return }
            let k = min(window?.screen.scale ?? 3, Renderer.size.width / bounds.width)
            CATransaction.begin(); CATransaction.setDisableActions(true)
            metal.frame = bounds; metal.contentsScale = k
            metal.drawableSize = CGSize(width: (bounds.width * k).rounded(), height: (bounds.height * k).rounded())
            CATransaction.commit()
        }
    }
    func makeUIView(context: Context) -> Plate { let v = Plate(); v.backgroundColor = .black; v.metal = layer; v.layer.addSublayer(layer); return v }
    func updateUIView(_ v: Plate, context: Context) {}
}

struct Round: ButtonStyle {
    var size = 50.0, active = false
    func makeBody(configuration c: Configuration) -> some View {
        c.label.font(.system(size: size * 0.4, weight: .medium)).foregroundStyle(active ? Color.on : .white)
            .frame(width: size, height: size).background(Color.plate, in: Circle())
            .overlay { if active { Circle().strokeBorder(Color.on, lineWidth: 2) } }
            .scaleEffect(c.isPressed ? 0.92 : 1).contentShape(Circle())
    }
}

struct CameraView: View {
    enum Tray { case color, effect }
    @StateObject private var camera = Camera()
    @AppStorage("language") private var language = Language.system
    @Environment(\.scenePhase) private var phase
    @State private var tray: Tray?
    @State private var about = false
    @State private var viewer = false
    @State private var blink = false
    @State private var zoom = 1.0
    @State private var grip: Double?
    @State private var showZoom = false
    @State private var ready = false

    var body: some View {
        GeometryReader { g in
            let h = min(g.size.height, g.size.width * 16 / 9)
            ZStack(alignment: .top) {
                Color.black
                Finder(layer: camera.layer).frame(width: h * 9 / 16, height: h)
                    .overlay { Color.black.opacity(blink ? 1 : 0).allowsHitTesting(false) }
                    .contentShape(Rectangle()).gesture(swipe).simultaneousGesture(pinch).onTapGesture { withAnimation(.snappy) { tray = nil } }
                    .padding(.top, min(g.safeAreaInsets.top, g.size.height - h)).accessibilityHidden(true)
                VStack(spacing: 0) {
                    top
                    Spacer()
                    controls
                }
                .padding(.top, g.safeAreaInsets.top).padding(.bottom, max(14, g.safeAreaInsets.bottom)).padding(.horizontal, 20)
                if !ready { loading }
            }
            .ignoresSafeArea()
        }
        .background(Color.black)
        .environment(\.language, language)
        .onChange(of: phase, initial: true) {
            if phase == .active { camera.run() } else if phase == .background { camera.pause() }
            UIApplication.shared.isIdleTimerDisabled = phase == .active
        }
        .onChange(of: camera.live) { withAnimation(.easeOut(duration: 0.5).delay(0.5)) { ready = true } }
        .sheet(isPresented: $about) { AboutView(language: $language).environment(\.language, language) }
        .fullScreenCover(isPresented: $viewer) { ShotsView(shots: camera.shots).environment(\.language, language) }
        .alert(message, isPresented: Binding(get: { camera.problem != nil }, set: { if !$0 { camera.problem = nil } })) {
            if camera.problem == .denied || camera.problem == .notSaved {
                Button(Word.settings(language)) { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }
            }
            Button(Word.ok(language), role: .cancel) {}
        }
    }

    private var message: String {
        switch camera.problem {
        case .denied: Word.denied(language)
        case .missing: Word.missing(language)
        case .notSaved: Word.notSaved(language)
        case .full: Word.full(language)
        case .broken: Word.broken(language)
        case nil: ""
        }
    }

    private var loading: some View {
        Color.black.overlay { Image("Poster").resizable().scaledToFill() }.clipped().ignoresSafeArea().transition(.opacity).accessibilityLabel("Glitch Camera")
    }

    private var top: some View {
        ZStack {
            if let start = camera.recording {
                Text(start, style: .timer).monospacedDigit().padding(.horizontal, 8).padding(.vertical, 2).background(Color(red: 0.9, green: 0.16, blue: 0.1), in: RoundedRectangle(cornerRadius: 5))
            } else if showZoom {
                Text(String(format: "%.1f×", zoom)).monospacedDigit()
            } else if camera.alone {
                Text(Word.nobody(language)).padding(.horizontal, 12).padding(.vertical, 4).background(.black.opacity(0.6), in: Capsule())
            }
            HStack {
                Spacer()
                Button { about = true } label: { Image(systemName: "info.circle").font(.system(size: 22)).frame(width: 48, height: 48).shadow(radius: 3) }
                    .accessibilityLabel(Word.about(language)).opacity(camera.recording == nil ? 1 : 0).disabled(camera.recording != nil)
            }
        }
        .font(.system(size: 14, weight: .semibold)).foregroundStyle(.white).frame(height: 48).padding(.trailing, -12)
    }

    private var controls: some View {
        let busy = camera.recording != nil
        return VStack(spacing: 14) {
            if tray == .color, !busy { colors.transition(.opacity.combined(with: .move(edge: .bottom))) }
            if tray == .effect, !busy { effect.transition(.opacity.combined(with: .move(edge: .bottom))) }
            ZStack {
                HStack {
                    Button { open(.color) } label: { Image(systemName: "camera.filters") }.buttonStyle(Round(active: tray == .color)).accessibilityLabel(Word.color(language))
                    Spacer()
                    Button { open(.effect) } label: { Image(systemName: "slider.horizontal.3") }.buttonStyle(Round(active: tray == .effect)).accessibilityLabel(Word.effect(language))
                }
                .opacity(busy ? 0 : 1).disabled(busy)
                shutter
                if camera.movie, !busy {
                    HStack(spacing: 0) {
                        Color.clear.frame(width: 76 + 40 + 24, height: 1)
                        Button { camera.sound.toggle() } label: { Image(systemName: camera.sound ? "mic" : "mic.slash") }.buttonStyle(Round(size: 40))
                            .accessibilityLabel(Word.sound(language)).accessibilityAddTraits(camera.sound ? .isSelected : [])
                    }
                }
            }
            HStack {
                Button { viewer = true } label: {
                    if let s = camera.shots.last { Image(uiImage: s.thumbnail).resizable().scaledToFill().frame(width: 50, height: 50).clipShape(Circle()).id(s.id).transition(.scale(scale: 0.7)) } else { Color.clear }
                }
                .buttonStyle(Round()).disabled(camera.shots.isEmpty).accessibilityLabel(Word.last(language))
                Spacer()
                modes
                Spacer()
                Button { camera.flip(); zoom = 1 } label: { Image(systemName: "arrow.triangle.2.circlepath") }.buttonStyle(Round()).accessibilityLabel(Word.flip(language))
            }
            .opacity(busy ? 0 : 1).disabled(busy).animation(.snappy, value: camera.shots)
        }
        .frame(maxWidth: 400)
    }

    private var shutter: some View {
        Button {
            if !camera.movie {
                camera.shoot(); blink = true
                withAnimation(.easeOut(duration: 0.2).delay(0.06)) { blink = false }
            } else if camera.recording == nil { tray = nil; camera.startRecording() } else { camera.stopRecording() }
        } label: {
            ZStack {
                Circle().strokeBorder(.white, lineWidth: 4)
                RoundedRectangle(cornerRadius: camera.recording == nil ? 31 : 6)
                    .fill(camera.movie ? Color(red: 0.9, green: 0.16, blue: 0.1) : .white)
                    .frame(width: camera.recording == nil ? 62 : 30, height: camera.recording == nil ? 62 : 30)
            }
            .frame(width: 76, height: 76).contentShape(Circle()).animation(.snappy(duration: 0.2), value: camera.recording)
        }
        .buttonStyle(.plain).sensoryFeedback(.impact(weight: .medium), trigger: camera.recording)
        .accessibilityLabel((camera.recording != nil ? Word.stop : camera.movie ? .record : .shutter)(language))
    }

    private var modes: some View {
        HStack(spacing: 0) {
            ForEach([true, false], id: \.self) { movie in
                Button { set(movie: movie) } label: {
                    Text((movie ? Word.video : .photo)(language)).font(.system(size: 15, weight: .semibold)).foregroundStyle(camera.movie == movie ? Color.on : .white)
                        .frame(minWidth: 84, minHeight: 42).background { if camera.movie == movie { Capsule().fill(.white.opacity(0.13)) } }.contentShape(Capsule())
                }
                .buttonStyle(.plain).accessibilityAddTraits(camera.movie == movie ? .isSelected : [])
            }
        }
        .padding(4).background(Color.plate, in: Capsule())
    }

    private var colors: some View {
        HStack(spacing: 8) {
            ForEach(Array((Word.looks[language] ?? []).enumerated()), id: \.offset) { i, name in
                Button { camera.look = i } label: {
                    VStack(spacing: 5) {
                        Group { if camera.swatches.indices.contains(i) { Image(uiImage: camera.swatches[i]).resizable() } else { Color(white: 0.2) } }
                            .aspectRatio(1, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 9))
                            .overlay { if camera.look == i { RoundedRectangle(cornerRadius: 9).strokeBorder(Color.on, lineWidth: 2) } }
                        Text(name).font(.system(size: 12, weight: .semibold)).foregroundStyle(camera.look == i ? Color.on : .white)
                    }
                }
                .buttonStyle(.plain).accessibilityAddTraits(camera.look == i ? .isSelected : [])
            }
        }
        .padding(12).background(Color(white: 0.11).opacity(0.86), in: RoundedRectangle(cornerRadius: 22))
    }

    private var effect: some View {
        VStack(spacing: 0) {
            HStack(spacing: 6) {
                Text(Word.effect(language)).font(.system(size: 13, weight: .semibold))
                Text("\(Int((camera.amount * 100).rounded()))").font(.system(size: 15, weight: .bold)).monospacedDigit().foregroundStyle(Color.on)
            }
            .padding(.top, 12).accessibilityHidden(true)
            Dial(value: $camera.amount, label: Word.effect(language))
        }
        .padding(.bottom, 6).background(Color(white: 0.11).opacity(0.86), in: RoundedRectangle(cornerRadius: 22)).clipShape(RoundedRectangle(cornerRadius: 22))
    }

    private func open(_ t: Tray) {
        if t == .color, tray != .color { camera.refreshSwatches() }
        withAnimation(.snappy) { tray = tray == t ? nil : t }
    }

    private func set(movie: Bool) { if camera.recording == nil { withAnimation(.snappy) { camera.movie = movie } } }

    /// Sideways: photo or video. Up: the effect. Down: close it.
    private var swipe: some Gesture {
        DragGesture(minimumDistance: 30).onEnded { g in
            guard camera.recording == nil, grip == nil else { return }
            let x = g.translation.width, y = g.translation.height
            if abs(x) > 50, abs(x) > abs(y) * 1.5 { set(movie: x > 0) }
            else if y < -50 { if tray != .effect { open(.effect) } }
            else if y > 30 { withAnimation(.snappy) { tray = nil } }
        }
    }

    private var pinch: some Gesture {
        MagnifyGesture().onChanged { g in
            let start = grip ?? zoom; grip = start; showZoom = true
            camera.zoom(start * g.magnification) { zoom = $0 }
        }.onEnded { _ in
            grip = nil
            Task { try? await Task.sleep(for: .seconds(0.9)); if grip == nil { showZoom = false } }
        }
    }
}
