# Voice model and runtime

- `campplus.onnx.part0` + `.part1`: CAM++ speaker-verification model trained on VoxCeleb
  (iic/speech_campplus_sv_en_voxceleb_16k from Alibaba's 3D-Speaker project, Apache License 2.0), in the ONNX
  export published by the sherpa-onnx project (k2-fsa/sherpa-onnx, release "speaker-recongition-models",
  file `3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx`, sha256 starts 98daf9bcf1c8abf3).
  Split in two because Cloudflare serves files up to 25 MiB; the app joins the parts in the browser.
- `../ort/`: ONNX Runtime Web 1.31.1 (Microsoft, MIT License).

Everything runs on the tablet. No audio is sent anywhere for voice recognition.
