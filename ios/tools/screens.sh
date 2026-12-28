# Runs the app in the simulators and keeps pictures of it. Called by .github/workflows/ios.yml from ios/
mkdir -p shots; app=com.makobouzu.glitchcamera
xcrun simctl list devicetypes > shots/types.txt; xcrun simctl list runtimes >> shots/types.txt; xcrun simctl help > shots/help.txt 2>&1; xcrun simctl help ui >> shots/help.txt 2>&1; xcrun simctl help io >> shots/help.txt 2>&1
run=$(xcrun simctl list runtimes -j | python3 -c "import json,sys;print([r['identifier'] for r in json.load(sys.stdin)['runtimes'] if r['isAvailable'] and r['identifier'].split('.')[-1].startswith('iOS')][-1])")
one() { # name, device, screens...
  name=$1; id=$(xcrun simctl create "$name" "$2" "$run" 2>>shots/log.txt) || { echo "::warning::no simulator for $2"; return; }; shift 2
  xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" >/dev/null
  xcrun simctl install "$id" build/Release-iphonesimulator/GlitchCamera.app
  for s in "$@"; do
    xcrun simctl launch --terminate-running-process "$id" $app $(echo "$s" | tr ',' ' ') >>shots/log.txt 2>&1; sleep 10
    xcrun simctl io "$id" screenshot "shots/$name$s.png" >>shots/log.txt 2>&1
    xcrun simctl spawn "$id" launchctl list | grep -q $app || echo "::error::the app closed: $name $s"
  done
}
one phone "iPhone 17 Pro" -video -color
one pad "$(xcrun simctl list devicetypes | grep -oE '^iPad Pro 13[^(]*\([^)]*\)' | tail -1)" -effect -landscape,-video -landscape,-color
one duo "iPhone Duo" -video
echo "::notice::$(ls shots | tr '\n' ' ')"
