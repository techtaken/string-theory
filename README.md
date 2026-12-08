# air lab ✦

Seven browser experiments where your webcam turns your hands, face, breath and body into controllers for things that aren't really there.

**Play:** https://techtaken.github.io/string-theory/

| Experiment | What you do | Tracks |
| --- | --- | --- |
| [string theory](https://techtaken.github.io/string-theory/strings/) | Pinch the air to stretch glowing guitar strings, pluck them, retune them while they ring | hands |
| [Air Sculpt](https://techtaken.github.io/string-theory/sculpt/) | Paint neon, ribbon, ink or stardust lines in 3D, then grab the sculpture with both hands and spin it | hands |
| [Slime & Cloth](https://techtaken.github.io/string-theory/slime/) | Poke, stretch and split googly-eyed slimes; grab, slice and rip a silk curtain; catch a falling scarf | hands |
| [Pocket Galaxy](https://techtaken.github.io/string-theory/galaxy/) | Grow planets and slingshot them into orbit, make black holes with your fist, squeeze for a supernova | hands |
| [Catch the Rain](https://techtaken.github.io/string-theory/rain/) | Rain, sand, snow and sakura petals land on your actual silhouette | body |
| [Spell Duel](https://techtaken.github.io/string-theory/spells/) | Draw runes in the air to cast spells against AI wizards or a friend online | hands |
| [Blow](https://techtaken.github.io/string-theory/blow/) | Blow on a dandelion, diyas, birthday candles and soap bubbles | microphone, face |

Every experiment also works with a mouse or touch screen.

## How it works

- **Tracking:** Google's [MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide) (hand landmarker, face landmarker with blendshapes, selfie segmenter) run in the browser via WebAssembly / WebGL. The video never leaves your device.
- **Shared code:** `lib/air.js` handles the camera, model loading (GPU with CPU fallback), mirrored screen mapping, a hand-gesture tracker (pinch with hysteresis, fist, point, open palm, fingertip swipes), Web Audio helpers and the common UI. `lib/air.css` is the shared chrome.
- **string theory:** Karplus-Strong strings in an `AudioWorklet`; fractional delay lines let pitch glide while a string rings.
- **Air Sculpt:** 3D strokes projected on a 2D canvas with depth sorting, hand size as depth, symmetry copies, `MediaRecorder` spin videos, autosave.
- **Slime & Cloth:** position-based dynamics: pressure + shape-matching soft bodies that split and merge; verlet cloth with tearing and slicing.
- **Pocket Galaxy:** sub-stepped N-body gravity, slingshot trajectory prediction, supernova and star re-formation, one note per orbit.
- **Catch the Rain:** the segmentation mask becomes a collision grid every frame; rain particles splash and run along surface normals; sand and snow settle in a cellular automaton and get flung when you move.
- **Spell Duel:** a `$1` unistroke recogniser (`spells/dollar.js`) with generated rune templates; online duels use [PeerJS](https://peerjs.com/) for the data channel and webcam portals.
- **Blow:** breath detection from microphone loudness above an adaptive noise floor, gated by spectral flatness / low-band energy, and confirmed by the face mesh's lip pucker.

No build step: every page is plain HTML + ES modules.

## Run locally

ES modules need a web server (opening the files directly won't load `lib/air.js`):

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Camera and microphone need `localhost` or HTTPS.
