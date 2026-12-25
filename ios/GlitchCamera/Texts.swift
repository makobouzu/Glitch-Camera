import SwiftUI

enum Language: String, CaseIterable, Identifiable {
    case en, ja
    var id: String { rawValue }
    var name: String { self == .en ? "English" : "日本語" }
    static var system: Language { Locale.preferredLanguages.first?.hasPrefix("ja") == true ? .ja : .en }
}

enum Word: String {
    case lead, privacy, policy, credits, licence, language, video, photo, effect, color, about, close, flip, sound, shutter, record, stop, last, back, share, saved
    case nobody, denied, missing, notSaved, full, broken, settings, ok, today, yesterday

    func callAsFunction(_ l: Language) -> String { (l == .ja ? Self.ja : Self.en)[self] ?? rawValue }

    static let looks: [Language: [String]] = [.en: ["None", "Neon", "Cold", "Mono"], .ja: ["なし", "ネオン", "寒色", "白黒"]]

    private static let en: [Word: String] = [
        .lead: "There were times when I did not want to see people. I wished that only they would disappear, as if lost in a glitch. This camera came from that wish. Anyone in the picture breaks apart and vanishes, like a bug in a computer.",
        .privacy: "Everything is processed on this device. Nothing is stored in the cloud or on a server.",
        .policy: "Privacy policy", .credits: "Credits", .licence: "Person detection: YOLOX (Apache License 2.0)", .language: "Language", .video: "Video", .photo: "Photo", .effect: "Effect", .color: "Color",
        .about: "About and language", .close: "Close", .flip: "Switch camera", .sound: "Record sound", .shutter: "Take photo", .record: "Record", .stop: "Stop recording",
        .last: "Your shots", .back: "Back to camera", .share: "Share", .saved: "Saved in Photos",
        .nobody: "Point it at people", .denied: "Camera access is off. Allow it in Settings to use the camera.", .missing: "No camera is available on this device.",
        .notSaved: "The shot could not be saved. Allow access to Photos in Settings. Until you close the app you can still share it from the thumbnail.",
        .broken: "The camera could not start on this device. Restart the app, or install it again.",
        .full: "The shot could not be written. There may not be enough free space.", .settings: "Open Settings", .ok: "OK", .today: "Today", .yesterday: "Yesterday",
    ]
    private static let ja: [Word: String] = [
        .lead: "人を見たくないときがあった。グリッチがかかったように、人だけが見えなくなればいいのにと思った。このカメラは、その思いから生まれた。写った人は、パソコンのバグのように崩れて消えていく。",
        .privacy: "処理は端末の中だけで行われ、クラウドやサーバに保存されることはありません。",
        .policy: "プライバシーポリシー", .credits: "クレジット", .licence: "人物検出：YOLOX (Apache License 2.0)", .language: "言語", .video: "ビデオ", .photo: "写真", .effect: "エフェクト", .color: "色味",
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
