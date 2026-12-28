import SwiftUI

struct AboutView: View {
    @Binding var language: Language
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text("Glitch Camera").font(.title2.bold())
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark") }.buttonStyle(Round(size: 40)).accessibilityLabel(Word.close(language))
                }
                Text(Word.lead(language))
                Picker(Word.language(language), selection: $language) { ForEach(Language.allCases) { Text($0.name).tag($0) } }.pickerStyle(.segmented)
                heading(.features)
                list(Word.featureLines)
                heading(.privacy)
                list(Word.privacyLines)
                link(Word.policy(language), "https://glitch-camera.vercel.app/privacy.html")
                heading(.credits)
                link("makobouzu (Makoto Amano)", "https://www.mako-bouzu.com")
                link(Word.origin(language), "https://x.com/makobouzu69/status/1380975565893591040")
                link(Word.licence(language), "https://github.com/Megvii-BaseDetection/YOLOX/blob/main/LICENSE")
            }
            .font(.system(size: 16, weight: .medium)).lineSpacing(5).tint(.white).padding(22)
        }
        .presentationDetents([.medium, .large]).presentationCornerRadius(26).presentationBackground(Color(white: 0.11)).preferredColorScheme(.dark)
    }

    private func heading(_ w: Word) -> some View { Text(w(language)).font(.system(size: 13, weight: .semibold)).foregroundStyle(.secondary).padding(.top, 6) }

    private func link(_ text: String, _ url: String) -> some View {
        Link(destination: URL(string: url)!) { Text(text).underline().multilineTextAlignment(.leading) }
    }

    private func list(_ lines: [Language: [String]]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(lines[language] ?? [], id: \.self) { line in
                HStack(alignment: .firstTextBaseline, spacing: 8) { Text("・").frame(width: 12).accessibilityHidden(true); Text(line) }
            }
        }
    }
}
