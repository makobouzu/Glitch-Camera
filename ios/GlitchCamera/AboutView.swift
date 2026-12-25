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
                Text(Word.privacy(language))
                heading(.language)
                Picker(Word.language(language), selection: $language) { ForEach(Language.allCases) { Text($0.name).tag($0) } }.pickerStyle(.segmented)
                heading(.credits)
                Link("makobouzu (Makoto Amano)", destination: URL(string: "https://www.mako-bouzu.com")!).underline()
                Link(Word.licence(language), destination: URL(string: "https://github.com/Megvii-BaseDetection/YOLOX/blob/main/LICENSE")!).underline()
                Link(Word.policy(language), destination: URL(string: "https://glitch-camera.vercel.app/privacy.html")!).underline()
            }
            .font(.system(size: 16, weight: .medium)).lineSpacing(5).tint(.white).padding(22)
        }
        .presentationDetents([.medium, .large]).presentationCornerRadius(26).presentationBackground(Color(white: 0.11)).preferredColorScheme(.dark)
    }

    private func heading(_ w: Word) -> some View { Text(w(language)).font(.system(size: 13, weight: .semibold)).foregroundStyle(.secondary).padding(.top, 6) }
}
