# Runs the app in the simulators and keeps pictures of it. Called by .github/workflows/ios.yml from ios/
mkdir -p shots; app=com.makobouzu.glitchcamera; sim=com.apple.CoreSimulator.SimRuntime
[ -f build/Release-iphonesimulator/GlitchCamera.app/default.metallib ] || exit 0
one() { # name, device, runtime, display, screens...
  name=$1; id=$(xcrun simctl create "$1" "$2" "$sim.$3") || { echo "::warning::no simulator for $2"; return; }; display=$4; shift 4
  xcrun simctl bootstatus "$id" -b >/dev/null; xcrun simctl install "$id" build/Release-iphonesimulator/GlitchCamera.app
  for s in "$@"; do
    xcrun simctl launch --terminate-running-process "$id" $app $(echo "$s" | tr ',' ' '); sleep 12
    xcrun simctl io "$id" screenshot $display "shots/$name$s.png"
    xcrun simctl spawn "$id" launchctl list | grep -q $app && echo "::notice::runs: $name $s" || echo "::error::the app closed: $name $s"
  done
  xcrun simctl shutdown "$id"
}
one phone "iPhone 17 Pro" iOS-27-2 "" -video -color
one pad "iPad Pro 13-inch (M5)" iOS-27-2 "" -effect -landscape,-video -landscape,-color
one duo "iPhone Duo" iOS-27-1 --display=1 -video
