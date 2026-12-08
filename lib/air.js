// air lab — shared helpers: camera, MediaPipe models, hand gestures, audio, UI.
export const $ = q => document.querySelector(q);
export const $$ = q => [...document.querySelectorAll(q)];
export const now = () => performance.now();
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.random() * arr.length | 0];
export const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;

/* ---------------- MediaPipe ---------------- */
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
export const MODELS = {
  hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  seg: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite'
};
let Vp = null, FSp = null;
async function mp() {
  if (!Vp) Vp = import(MP + '/vision_bundle.mjs');
  const V = await Vp;
  if (!FSp) FSp = V.FilesetResolver.forVisionTasks(MP + '/wasm');
  return [V, await FSp];
}
async function make(cls, model, opts) {
  const [V, fs] = await mp();
  let err;
  for (const delegate of ['GPU', 'CPU']) {
    try { return await V[cls].createFromOptions(fs, { ...opts, baseOptions: { modelAssetPath: model, delegate } }); }
    catch (e) { err = e; }
  }
  throw err;
}
export const loadHands = (numHands = 2) => make('HandLandmarker', MODELS.hand, { runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .6, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
export const loadFace = () => make('FaceLandmarker', MODELS.face, { runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: .5, minTrackingConfidence: .5 });
export const loadSegmenter = () => make('ImageSegmenter', MODELS.seg, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });

export async function startCamera(video, { w = 1280, h = 720 } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: w }, height: { ideal: h }, facingMode: 'user' }, audio: false });
  video.srcObject = stream; video.muted = true; video.playsInline = true;
  await video.play();
  document.body.classList.add('cam');
  return stream;
}
/** where the (mirrored, object-fit:cover) video lands on screen */
export function coverRect(video, W, H) {
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720, sc = Math.max(W / vw, H / vh), dw = vw * sc, dh = vh * sc;
  return { ox: (W - dw) / 2, oy: (H - dh) / 2, dw, dh, sc, vw, vh };
}
export const toScreen = (p, r) => ({ x: r.ox + (1 - p.x) * r.dw, y: r.oy + p.y * r.dh, z: p.z });
/** true once per new decoded video frame */
export function freshFrame(video, st) {
  if (!video.srcObject || video.readyState < 2) return false;
  if (video.currentTime === st.vt) return false;
  st.vt = video.currentTime; return true;
}

/* ---------------- hands ---------------- */
export const CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
export const TIPS = [4, 8, 12, 16, 20];
const PIPS = [3, 6, 10, 14, 18];
/**
 * Turns raw landmarks into hand states with gestures:
 * h.pts (screen px), h.size, h.palm, h.vel, h.pinch (with hysteresis), h.pp (smoothed pinch point),
 * h.pinchAmt 0..1, h.ext [index,middle,ring,pinky], h.open, h.fist, h.point, h.seg(tip) → swipe segment.
 */
export class HandTracker {
  constructor(o = {}) {
    Object.assign(this, { pinchOn: .3, pinchOff: .46, smooth: .55, onPinchStart: null, onPinchMove: null, onPinchEnd: null, onLost: null }, o);
    this.map = {}; this.list = [];
  }
  update(result, rect, t) {
    const seen = new Set(), used = {}, lms = (result && result.landmarks) || [];
    lms.forEach((lm, i) => {
      const hd = result.handedness && result.handedness[i] && result.handedness[i][0];
      let key = (hd && hd.categoryName) || 'Hand';
      if (used[key]) key += i; used[key] = 1; seen.add(key);
      const h = this.map[key] || (this.map[key] = { key, label: key, pinch: false, pp: null, palm: null, vel: { x: 0, y: 0 }, last: {}, t: 0, born: t, gest: '', gestT: t });
      const dt = h.t ? Math.max(.004, (t - h.t) / 1000) : .016;
      const pts = lm.map(p => ({ x: rect.ox + (1 - p.x) * rect.dw, y: rect.oy + p.y * rect.dh, z: p.z }));
      if (h.pts) for (const k of TIPS) h.last[k] = { x: h.pts[k].x, y: h.pts[k].y, t: h.t };
      h.pts = pts;
      h.size = Math.max(20, dist(pts[0], pts[9]));
      const pi = [0, 5, 9, 13, 17], palm = { x: 0, y: 0 };
      for (const k of pi) { palm.x += pts[k].x / 5; palm.y += pts[k].y / 5; }
      if (h.palm) { const vx = (palm.x - h.palm.x) / dt, vy = (palm.y - h.palm.y) / dt; h.vel = { x: h.vel.x * .5 + vx * .5, y: h.vel.y * .5 + vy * .5 }; }
      h.palm = palm;
      h.ext = [1, 2, 3, 4].map(f => dist(pts[TIPS[f]], pts[0]) > dist(pts[PIPS[f]], pts[0]) * 1.12);
      h.thumbExt = dist(pts[4], pts[17]) > dist(pts[3], pts[17]) * 1.05 && dist(pts[4], pts[5]) > h.size * .45;
      const n = h.ext.filter(Boolean).length;
      let near = 0; for (const k of [8, 12, 16, 20]) near = Math.max(near, dist(pts[k], palm) / h.size);
      h.open = n >= 4 && h.thumbExt; h.fist = n === 0 && near < .72; h.point = h.ext[0] && !h.ext[1] && !h.ext[2] && !h.ext[3];
      const g = h.fist ? 'fist' : h.open ? 'open' : h.point ? 'point' : 'other';
      if (g !== h.gest) { h.gest = g; h.gestT = t; }
      h.pr = dist(pts[4], pts[8]) / h.size;
      h.pinchAmt = clamp(1 - (h.pr - .25) / .5, 0, 1);
      const raw = { x: (pts[4].x + pts[8].x) / 2, y: (pts[4].y + pts[8].y) / 2 };
      h.pp = h.pp ? { x: lerp(h.pp.x, raw.x, this.smooth), y: lerp(h.pp.y, raw.y, this.smooth) } : raw;
      h.tip = pts[8];
      h.t = t; h.seen = t;
      if (!h.pinch && h.pr < this.pinchOn) { h.pinch = true; h.pinchT = t; this.onPinchStart && this.onPinchStart(h, h.pp); }
      else if (h.pinch && h.pr > this.pinchOff) { h.pinch = false; this.onPinchEnd && this.onPinchEnd(h); }
      if (h.pinch && this.onPinchMove) this.onPinchMove(h, h.pp);
    });
    for (const k in this.map) {
      const h = this.map[k];
      if (!seen.has(k) && t - h.seen > 160) {
        if (h.pinch) { h.pinch = false; this.onPinchEnd && this.onPinchEnd(h); }
        this.onLost && this.onLost(h); delete this.map[k];
      }
    }
    this.list = Object.values(this.map);
    return this.list;
  }
  /** fingertip movement since the previous frame, or null */
  static seg(h, tip) {
    const a = h.last[tip], b = h.pts && h.pts[tip];
    if (!a || !b || h.t - a.t > 130) return null;
    const d = dist(a, b), dt = Math.max(.004, (h.t - a.t) / 1000);
    return { p0: a, p1: b, d, speed: d / dt, vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
  }
}
export function drawHand(ctx, h, { bone = 'rgba(255,255,255,.55)', joint = '#fff', tip = null, lw = 2, r = 2.6, alpha = 1 } = {}) {
  const P = h.pts; if (!P) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = bone; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); for (const [a, b] of CONN) { ctx.moveTo(P[a].x, P[a].y); ctx.lineTo(P[b].x, P[b].y); } ctx.stroke();
  for (let i = 0; i < 21; i++) { const t = TIPS.includes(i); ctx.fillStyle = t && tip ? tip : joint; ctx.beginPath(); ctx.arc(P[i].x, P[i].y, t ? r * 1.5 : r, 0, 7); ctx.fill(); }
  ctx.restore();
}
/** segment intersection: returns u along (a,b) or null */
export function segX(p, q, a, b) {
  const rx = q.x - p.x, ry = q.y - p.y, sx = b.x - a.x, sy = b.y - a.y, d = rx * sy - ry * sx;
  if (Math.abs(d) < 1e-9) return null;
  const t = ((a.x - p.x) * sy - (a.y - p.y) * sx) / d, u = ((a.x - p.x) * ry - (a.y - p.y) * rx) / d;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? u : null;
}

/* ---------------- canvas ---------------- */
export function stage(canvas, { maxDpr = 2, onResize } = {}) {
  const ctx = canvas.getContext('2d');
  const st = { canvas, ctx, W: 1, H: 1, dpr: 1 };
  function resize() {
    st.dpr = Math.min(maxDpr, devicePixelRatio || 1); st.W = innerWidth; st.H = innerHeight;
    canvas.width = st.W * st.dpr | 0; canvas.height = st.H * st.dpr | 0; ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    onResize && onResize(st);
  }
  addEventListener('resize', resize); resize();
  return st;
}
export function loop(fn) {
  let last = now();
  function f() { const t = now(), dt = Math.min(.05, (t - last) / 1000); last = t; fn(t, dt); requestAnimationFrame(f); }
  requestAnimationFrame(f);
}

/* ---------------- audio ---------------- */
export function impulse(ac, dur = 2.5, dec = 2.5) {
  const sr = ac.sampleRate, n = sr * dur | 0, b = ac.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, dec); }
  return b;
}
export function noiseBuffer(ac, sec = 2, color = 'white') {
  const sr = ac.sampleRate, n = sr * sec | 0, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0);
  let l = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (color === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; }
    else if (color === 'pink') { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .2; }
    else d[i] = w;
  }
  return b;
}
/** one AudioContext per page with master → compressor, plus a reverb send */
export function createAudio({ reverb = .25, volume = .85 } = {}) {
  const ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .2;
  const out = ac.createGain(); out.gain.value = volume; comp.connect(out); out.connect(ac.destination);
  const master = ac.createGain(); master.connect(comp);
  const conv = ac.createConvolver(); conv.buffer = impulse(ac, 2.6, 2.4);
  const send = ac.createGain(); send.gain.value = reverb; master.connect(conv); conv.connect(send); send.connect(comp);
  const A = { ac, out, comp, master, send, white: noiseBuffer(ac, 2), pink: noiseBuffer(ac, 2, 'pink'), brown: noiseBuffer(ac, 3, 'brown'), muted: false };
  A.setMuted = m => { A.muted = m; out.gain.setTargetAtTime(m ? 0 : volume, ac.currentTime, .05); };
  return A;
}
/** fire-and-forget oscillator note */
export function tone(A, { f = 440, f1 = null, type = 'sine', dur = .3, vol = .1, attack = .005, delay = 0, pan = 0, dest = null, detune = 0 } = {}) {
  if (!A) return;
  const ac = A.ac, t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let node = g;
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
  o.connect(g); node.connect(dest || A.master); o.start(t); o.stop(t + dur + .05);
  return o;
}
/** fire-and-forget filtered noise burst */
export function noiseHit(A, { dur = .2, vol = .2, filter = 'bandpass', f = 1000, f1 = null, q = 1, attack = .003, delay = 0, pan = 0, buf = 'white', dest = null, rate = 1 } = {}) {
  if (!A) return;
  const ac = A.ac, t = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = A[buf] || A.white; s.loop = true; s.playbackRate.value = rate; fl.type = filter; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f1) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let node = g;
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
  s.connect(fl); fl.connect(g); node.connect(dest || A.master);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
}
/** a continuous noise bed whose level / filter can be steered (wind, rain, hiss) */
export function noiseBed(A, { buf = 'pink', filter = 'lowpass', f = 1200, q = .7, dest = null } = {}) {
  const ac = A.ac, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = A[buf]; s.loop = true; fl.type = filter; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
  s.connect(fl); fl.connect(g); g.connect(dest || A.master); s.start();
  return { s, fl, g, set(level, freq, tc = .08) { const t = ac.currentTime; g.gain.setTargetAtTime(level, t, tc); if (freq) fl.frequency.setTargetAtTime(freq, t, tc); } };
}
export const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

/* ---------------- ui ---------------- */
let toastT;
export function toast(msg, ms = 2600) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const bar = $('.bar'); el.style.bottom = ((bar ? bar.offsetHeight : 0) + 26) + 'px';
  el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
}
export function status(msg) { const el = $('#st'); if (el) el.textContent = msg; }
/**
 * Wires the standard start card (#start with #goCam / #goMouse / #goBack) and help button (#bHelp).
 * begin(useCamera) is awaited after the click so audio can unlock inside the gesture.
 */
export function startCard(begin) {
  const ov = $('#start');
  const go = async cam => { document.body.classList.add('started'); ov.classList.add('hide'); await begin(cam); };
  $('#goCam') && ($('#goCam').onclick = () => go(true));
  $('#goMouse') && ($('#goMouse').onclick = () => go(false));
  $('#goBack') && ($('#goBack').onclick = () => ov.classList.add('hide'));
  $('#bHelp') && ($('#bHelp').onclick = () => ov.classList.remove('hide'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('started')) ov.classList.add('hide'); });
}
/** camera + chosen models with friendly status/toasts. Returns {stream, hands, face, seg} (missing ones are null). */
export async function setupVision(video, { hands = false, face = false, seg = false, numHands = 2, label = 'tracking' } = {}) {
  const res = { stream: null, hands: null, face: null, seg: null };
  status('asking for camera…');
  try { res.stream = await startCamera(video); }
  catch (e) { console.warn(e); toast('no camera, so mouse / touch mode is on'); status('mouse / touch mode'); return res; }
  status(`loading ${label}…`);
  try {
    const jobs = [];
    if (hands) jobs.push(loadHands(numHands).then(m => res.hands = m));
    if (face) jobs.push(loadFace().then(m => res.face = m));
    if (seg) jobs.push(loadSegmenter().then(m => res.seg = m));
    await Promise.all(jobs);
    status('camera on');
  } catch (e) {
    console.error(e); toast(`couldn't load ${label} (needs internet). mouse still works`, 4000); status('camera on · no tracking');
  }
  return res;
}
export function keys(map) {
  addEventListener('keydown', e => {
    if (!document.body.classList.contains('started') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const f = map[e.key.toLowerCase()] || map[e.key];
    if (f) { e.preventDefault(); f(e); }
  });
}
/** offer a canvas (or a dataURL) as a download */
export function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
