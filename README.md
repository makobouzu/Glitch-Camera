# Glitch Camera

https://glitch-camera.vercel.app

https://github.com/makobouzu/Glitch-Camera

A camera that finds people and breaks only the rectangle around each of them. Everything runs in the browser and no image leaves the device.

- `public/detector.js` detection worker (YOLO11n-seg, ONNX Runtime Web, WebGPU with WASM fallback)
- `public/render.js` glitch and color grading shaders (WebGL2)
- `public/cover.js`, `public/cover.jpg` the cover: a frame of the video 人を消す実験 (makobouzu, 2021) with the same glitch running on it
- `public/app.js` camera, video files, recording, UI
- `public/sw.js` keeps the model on the device
- `build.mjs` downloads the model, copies ONNX Runtime and packs the source archive

Run: `npm install && npm run build && npm start` (the camera needs https or localhost).

Embed: `<iframe src="https://glitch-camera.vercel.app" allow="camera; microphone; web-share">`

## License

Copyright (C) 2026 makobouzu (Makoto Amano). GNU Affero General Public License v3.0, see `LICENSE`.

- YOLO11 by Ultralytics, AGPL-3.0, https://github.com/ultralytics/ultralytics
- ONNX export of YOLO11n-seg from https://github.com/nomi30701/yolo-seg-onnxruntime-web
- ONNX Runtime by Microsoft, MIT, https://github.com/microsoft/onnxruntime
