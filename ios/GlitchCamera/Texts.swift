import SwiftUI

enum Language: String, CaseIterable, Identifiable {
    case en, ja
    var id: String { rawValue }
    var name: String { self == .en ? "English" : "日本語" }
    static var system: Language { Locale.preferredLanguages.first?.hasPrefix("ja") == true ? .ja : .en }
}

enum Word: String {
    case lead, features, privacy, origin, policy, credits, licence, language, video, photo, effect, color, about, close, flip, sound, shutter, record, stop, last, back, share, saved
    case nobody, denied, missing, notSaved, full, broken, settings, ok, today, yesterday

    func callAsFunction(_ l: Language) -> String { (l == .ja ? Self.ja : Self.en)[self] ?? rawValue }

    static let looks: [Language: [String]] = [.en: ["None", "Neon", "Cold", "Mono"], .ja: ["なし", "ネオン", "寒色", "白黒"]]

    static let featureLines: [Language: [String]] = [
        .en: ["Recognizes people and applies a glitch only to them", "Takes photos and videos, and saves them to Photos", "Glitch strength adjustable from 0 to 100",
              "In videos, the sound breaks up at the same moments as the picture (sound recording can be turned off)", "Four color looks: None, Neon, Cold and Mono"],
        .ja: ["人を認識し、その部分だけにグリッチをかける", "写真とビデオを撮影し、写真アプリに保存できる", "グリッチの強さを0から100で調整できる",
              "ビデオの音声にも、映像と同じ瞬間にノイズが入る（録音はオフにできる）", "色味は、なし、ネオン、寒色、白黒の4種類から選べる"],
    ]
    static let privacyLines: [Language: [String]] = [
        .en: ["All processing happens on the device", "Pictures and sound are never sent anywhere", "No ads and no account"],
        .ja: ["処理はすべて端末の中だけで行う", "映像や音声を外部に送信しない", "広告もアカウント登録もない"],
    ]

    private static let en: [Word: String] = [
        .lead: "A camera that recognizes people and glitches them.",
        .features: "Features", .privacy: "Privacy",
        .origin: "2021.04.11 Based on “An Experiment in Erasing People” (post on X)",
        .policy: "Privacy policy", .credits: "Credits", .licence: "Person detection: YOLOX (Apache License 2.0)", .language: "Language", .video: "Video", .photo: "Photo", .effect: "Effect", .color: "Color",
        .about: "About and language", .close: "Close", .flip: "Switch camera", .sound: "Record sound", .shutter: "Take photo", .record: "Record", .stop: "Stop recording",
        .last: "Your shots", .back: "Back to camera", .share: "Share", .saved: "Saved in Photos",
        .nobody: "Point it at people", .denied: "Camera access is off. Allow it in Settings to use the camera.", .missing: "No camera is available on this device.",
        .notSaved: "The shot could not be saved. Allow access to Photos in Settings. Until you close the app you can still share it from the thumbnail.",
        .broken: "The camera could not start on this device. Restart the app, or install it again.",
        .full: "The shot could not be written. There may not be enough free space.", .settings: "Open Settings", .ok: "OK", .today: "Today", .yesterday: "Yesterday",
    ]
    private static let ja: [Word: String] = [
        .lead: "人を画像認識して、グリッチをかけるカメラ",
        .features: "機能", .privacy: "プライバシー",
        .origin: "2021.04.11 人を消す実験(Xの投稿)をアプリ化したもの",
        .policy: "プライバシーポリシー", .credits: "制作", .licence: "人物検出：YOLOX (Apache License 2.0)", .language: "言語", .video: "ビデオ", .photo: "写真", .effect: "エフェクト", .color: "色味",
        .about: "概要と言語", .close: "閉じる", .flip: "カメラを切り替え", .sound: "音声を録音", .shutter: "写真を撮る", .record: "録画", .stop: "録画を停止",
        .last: "撮ったもの", .back: "カメラに戻る", .share: "共有", .saved: "写真アプリに保存済み",
        .nobody: "人にカメラを向けてください", .denied: "カメラの使用が許可されていません。設定で許可してください。", .missing: "この端末で使えるカメラが見つかりません。",
        .notSaved: "保存できませんでした。設定で写真へのアクセスを許可してください。アプリを閉じるまでは、サムネイルから共有できます。",
        .broken: "この端末で起動できませんでした。アプリを開き直すか、入れ直してください。",
        .full: "書き込めませんでした。空き容量が足りない可能性があります。", .settings: "設定を開く", .ok: "OK", .today: "今日", .yesterday: "昨日",
    ]
}

private struct LanguageKey: EnvironmentKey { static let defaultValue = Language.system }
extension EnvironmentValues { var language: Language { get { self[LanguageKey.self] } set { self[LanguageKey.self] = newValue } } }
extension Color {
    static let on = Color(red: 1, green: 0.84, blue: 0.04)
    static let plate = Color(white: 0.15).opacity(0.88)
}
