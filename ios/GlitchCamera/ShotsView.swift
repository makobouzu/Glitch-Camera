import AVKit
import SwiftUI

/// What was taken since the app was opened, laid out like the Photos app.
struct ShotsView: View {
    let shots: [Shot]
    @State private var current: UUID?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.language) private var language

    private var shot: Shot? { shots.first { $0.id == current } }

    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                if let shot {
                    VStack(spacing: 1) {
                        Text(day(shot.time)).font(.system(size: 15, weight: .semibold))
                        Text(shot.time, style: .time).font(.system(size: 12)).monospacedDigit()
                    }
                    .padding(.horizontal, 24).padding(.vertical, 6).frame(minWidth: 150).background(Color.plate, in: Capsule())
                }
                HStack { Button { dismiss() } label: { Image(systemName: "chevron.left") }.buttonStyle(Round(size: 44)).accessibilityLabel(Word.back(language)); Spacer() }
            }
            .padding(.horizontal, 16)
            TabView(selection: $current) {
                ForEach(shots) { s in
                    Group { if s.movie { Movie(url: s.url, playing: s.id == current) } else { Photo(url: s.url) } }.tag(Optional(s.id))
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            strip
            ZStack {
                Text(Word.saved(language)).font(.system(size: 13, weight: .semibold)).foregroundStyle(.secondary)
                HStack { if let shot { ShareLink(item: shot.url) { Image(systemName: "square.and.arrow.up") }.buttonStyle(Round()).accessibilityLabel(Word.share(language)) }; Spacer() }
            }
            .padding(.horizontal, 20).padding(.bottom, 8)
        }
        .background(Color.black.ignoresSafeArea()).foregroundStyle(.white).preferredColorScheme(.dark)
        .simultaneousGesture(DragGesture(minimumDistance: 40).onEnded { if $0.translation.height > 110, abs($0.translation.width) < 60 { dismiss() } })
        .onAppear { current = shots.last?.id }
    }

    private var strip: some View {
        GeometryReader { g in
            ScrollViewReader { r in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 3) {
                        ForEach(shots) { s in
                            let on = s.id == current
                            Button { withAnimation { current = s.id } } label: {
                                Image(uiImage: s.thumbnail).resizable().scaledToFill().frame(width: on ? 36 : 24, height: 36).clipShape(RoundedRectangle(cornerRadius: 4)).padding(.horizontal, on ? 8 : 0)
                            }
                            .buttonStyle(.plain).id(s.id)
                        }
                    }
                    .padding(.horizontal, g.size.width / 2 - 26)
                }
                .onChange(of: current, initial: true) { withAnimation { r.scrollTo(current, anchor: .center) } }
            }
        }
        .frame(height: 40)
    }

    private func day(_ d: Date) -> String {
        if Calendar.current.isDateInToday(d) { return Word.today(language) }
        if Calendar.current.isDateInYesterday(d) { return Word.yesterday(language) }
        return d.formatted(.dateTime.month().day().locale(Locale(identifier: language.rawValue)))
    }
}

private struct Photo: View {
    let url: URL
    @State private var image: UIImage?
    var body: some View {
        Color.clear.overlay { if let image { Image(uiImage: image).resizable().scaledToFit() } }
            .task { image = await UIImage(contentsOfFile: url.path)?.byPreparingForDisplay() }
    }
}

private struct Movie: View {
    let url: URL, playing: Bool
    @State private var player: AVPlayer?
    var body: some View {
        VideoPlayer(player: player)
            .onChange(of: playing, initial: true) {
                if playing {
                    DispatchQueue.global(qos: .userInitiated).async { try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, options: [.defaultToSpeaker, .allowBluetoothA2DP]) }
                    if player == nil { player = AVPlayer(url: url) }
                    player?.play()
                } else { player?.pause() }
            }
            .onDisappear { player?.pause(); player = nil }
    }
}
