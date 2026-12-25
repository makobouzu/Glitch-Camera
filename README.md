# Glitch Camera

https://glitch-camera.vercel.app

https://github.com/makobouzu/Glitch-Camera

A camera that finds people and breaks only the rectangle around each of them. Everything runs in the browser and no image leaves the device.

- `public/detector.js` detection worker (YOLO11n, ONNX Runtime Web; WebGPU, WASM fallback, and a small build for Safari)
- `public/flicker.js` when the glitch comes and goes, for each person separately
- `public/sound.js` breaks the recorded sound at the same moments
- `public/dial.js` the control for the effect
- `public/render.js` glitch and color grading shaders (WebGL2)
- `public/cover.js` the loading screen
- `assets/icon-1024.png` icon for the app stores
- `public/app.js` camera, recording, UI
- `public/sw.js` keeps the model on the device
- `build.mjs` downloads the model, copies ONNX Runtime and packs the source archive

Run: `npm install && npm run build && npm start` (the camera needs https or localhost).

Embed: `<iframe src="https://glitch-camera.vercel.app" allow="camera; microphone; web-share">`

## iPhone app

`ios/` is a native version (Swift, Metal, iOS 17 or later). It finds people with YOLOX-S by Megvii (Apache License 2.0), converted to Core ML by `ios/tools/convert.py`; it contains nothing from Ultralytics. Open `ios/GlitchCamera.xcodeproj` in Xcode 16 or later.

## License

Copyright (C) 2026 makobouzu (Makoto Amano). GNU Affero General Public License v3.0, see `LICENSE`.

- YOLO11 by Ultralytics, AGPL-3.0, https://github.com/ultralytics/ultralytics
- ONNX export of YOLO11n from https://github.com/nomi30701/yolo-object-detection-onnxruntime-web
- ONNX Runtime by Microsoft, MIT, https://github.com/microsoft/onnxruntime
