import SwiftUI

@main
struct GlitchCameraApp: App {
    var body: some Scene {
        WindowGroup { CameraView().preferredColorScheme(.dark).statusBarHidden() }
    }
}
