# string theory ✦

An instrument made of air. Your webcam tracks your hands, and you stretch glowing guitar strings between your fingers, then pluck them.

**Live:** https://techtaken.github.io/string-theory/

## How to play

| Gesture | What happens |
| --- | --- |
| Pinch with both hands, pull apart, let go | A new string appears. The preview shows its note first |
| Flick a finger through a string | It plays. A faster flick is louder; plucking near an end sounds brighter |
| Pinch an end of a string and drag | Retunes it live (shorter = higher), even while it is still ringing |
| Squeeze both ends together | Deletes the string |

No camera? Choose **use mouse / touch instead**. Drag on empty space to make a string and wave across strings to pluck them. On touch screens, hold for a moment before dragging to make a string.

**Keys:** `space` strum all · `L` loop · `P` polaroid · `F` frets on/off · `H` show/hide hands · `C` clear · `1` `2` `3` moods

## Extras

- **Moods:** golden hour (D major pentatonic, hearts), neon tokyo (A hirajoshi, stars), matcha café (F lydian, leaves). Each mood has its own colors, reverb and echo.
- **Frets / fretless:** snap every string to a note in the mood's scale, or let pitch slide freely.
- **Loop pedal:** record up to 16 s of plucks; the loop replays while you play over it.
- **Rain and vinyl crackle** ambience.
- **Polaroid:** saves a framed snapshot of your strings.

## How it works

- **Hand tracking:** [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) finds 21 points per hand in every frame. It runs in the browser, and the video never leaves your device.
- **Pinch:** the distance from thumb tip to index tip, divided by hand size, with hysteresis so pinches don't flicker.
- **Pluck:** each fingertip's movement since the last frame is tested for intersection with every string segment.
- **Sound:** a Karplus-Strong plucked-string synth running in an `AudioWorklet`. Each string is a fractional delay line, so its length (and pitch) can change smoothly while it vibrates. Pitch follows a real string: frequency ∝ 1 / length.
- **Visuals:** the first four standing-wave modes, weighted by where the string was plucked, on a canvas with additive glow and particles.

Everything is in one file, `index.html`, with no build step. It needs internet on first load to fetch the MediaPipe model, and HTTPS (or `file://`) so the browser allows camera access.

## Run locally

Open `index.html` in Chrome, or serve the folder:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```
