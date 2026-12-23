// The creature: a real-time 3D rig (three.js): its bodies, face, parts, poses and acts, drawn as a flat drawing (drawn.js: colour, shade
// and line). Ported from the frozen design reference (research/creature-void-design-2026-11-01/reference/2026-11-04/src/creature3d.js),
// whose geometry, poses and timing these are; what it looks like is not the reference's (the toon ink of its 'v1' level) but the drawn
// finish decided on 2026-12-22. Decisions carry their T<n> marker from the design record (DESIGN.md) where the reference has one.
// The creature is never named after the project that inspired its eyes.
//
// The eye language (big leaning ovals, lids, gaze, voice-driven pupils) is inspired by Void
// (https://github.com/PLAYER99-void/void, MIT, (c) 2026 PLAYER99-void). No Void code is used.
// three.js is MIT, (c) 2010-2026 three.js authors (see THIRD_PARTY_NOTICES.md).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { aimLid, flat, floorMat, lidMat, lineOf, lookEye, mat, mix, outline, setView, shade, stroke, tint } from './drawn.js';

// ---------- expressions and key poses (research/.../src/creature.js, the 2D sheets' generator) ----------
// Eye params: gx,gy gaze (-1..1); pr pupil radius factor; sy eye height factor; lid top cover (0..1); tilt (deg, + = inner corner down = cross)
// bot lower-lid cover (0..1, happy cheeks); kind: 'oval' | 'arc' (^ closed happy) | 'line' (closed) | 'x' | 'heart' | 'spiral'
const E = (o) => Object.assign({ gx: 0, gy: 0, pr: 1, sy: 1, sx: 1, lid: 0, tilt: 0, bot: 0, kind: 'oval' }, o);
const EXPR = {
  neutral: { L: E({}), R: E({}) },
  happy: { L: E({ bot: 0.36, lid: 0.04 }), R: E({ bot: 0.36, lid: 0.04 }) },
  joy: { L: E({ kind: 'arc' }), R: E({ kind: 'arc' }) },
  curious: { L: E({ gx: 0.45, gy: -0.15, sy: 1.08, lid: 0, pr: 1.05 }), R: E({ gx: 0.45, gy: -0.15, sy: 0.9, lid: 0.3, tilt: 10 }), tilt: 7 },
  surprised: { L: E({ sy: 1.14, sx: 1.06, lid: 0, pr: 0.62 }), R: E({ sy: 1.14, sx: 1.06, lid: 0, pr: 0.62 }), dy: -3 },
  confused: { L: E({ gx: -0.3, gy: -0.3, lid: 0.36, tilt: -14, sy: 0.92 }), R: E({ gx: -0.3, gy: -0.3, lid: 0, sy: 1.1 }), tilt: -6 },
  sad: { L: E({ gy: 0.45, lid: 0.32, tilt: -16, pr: 1.08 }), R: E({ gy: 0.45, lid: 0.32, tilt: -16, pr: 1.08 }), dy: 3 },
  sleepy: { L: E({ gy: 0.4, lid: 0.66, tilt: 0, sy: 0.92 }), R: E({ gy: 0.4, lid: 0.7, sy: 0.92 }), dy: 3 },
  focused: { L: E({ gy: 0.55, lid: 0.36, tilt: -3, pr: 0.92 }), R: E({ gy: 0.55, lid: 0.36, tilt: -3, pr: 0.92 }) },
  pleading: { L: E({ pr: 1.42, lid: 0.1, tilt: -18, sy: 1.04, gy: -0.1 }), R: E({ pr: 1.42, lid: 0.1, tilt: -18, sy: 1.04, gy: -0.1 }), shine: 2 },
  proud: { L: E({ kind: 'arc', gy: -0.4 }), R: E({ kind: 'arc', gy: -0.4 }), dy: -4, tilt: -4 },
  wink: { L: E({ bot: 0.3 }), R: E({ kind: 'arc' }), tilt: 5 },
  annoyed: { L: E({ gx: 0.5, lid: 0.48, tilt: 18, pr: 0.8 }), R: E({ gx: 0.5, lid: 0.48, tilt: 18, pr: 0.8 }) },
  love: { L: E({ kind: 'heart' }), R: E({ kind: 'heart' }) },
  error: { L: E({ kind: 'x' }), R: E({ kind: 'x' }) },
  dizzy: { L: E({ kind: 'spiral' }), R: E({ kind: 'spiral' }) },
  blink: { L: E({ kind: 'line' }), R: E({ kind: 'line' }) },
};
// Static key poses, a representative frame per state ([t, voice level]): a creature drawn still shows these
const KEY = { idle: [0.6, 0], listening: [0, 0.75], thinking: [0.3, 0], speaking: [0.4, 0.7], working: [0.4, 0], waiting: [0.3, 0], done: [0, 0] };

// ---------- bodies ----------
// How finely they are cut: the largest the product draws a creature is about 530 px to a unit, and there no silhouette is further than a
// third of a pixel from its curve. A body and an eyeball are cut the finest: the white of the eye ends where the two cross, nearly level.
const COLS = 96, ball = () => new THREE.SphereGeometry(1, COLS, 64);
// A profile as a draughtsman's one stroke: the curve through pts, gone on over the axis (so the top of a head is round, not a tiny point)
// and faired (its curvature jumps at each control point, which bent the edge of the shade there); it moves by a few thousandths.
function fair(pts, axis0 = pts[0][0] === 0) {
  const m = ([r, y]) => [-r, y], n = pts.length, all = [...(axis0 ? [m(pts[1])] : []), ...pts, m(pts[n - 2])], segs = all.length - 1, from = axis0 ? 1 : 0;
  const curve = new THREE.SplineCurve(all.map(([r, y]) => new THREE.Vector2(r, y)));
  let p = Array.from({ length: 145 }, (_, i) => curve.getPoint((from + (i / 144) * (n - 1)) / segs));
  const out = (q) => new THREE.Vector2(-q.x, q.y);
  for (let k = 0; k < 40; k++) p = p.map((q, i) => { const a = i ? p[i - 1] : axis0 ? out(p[1]) : q, b = i < 144 ? p[i + 1] : out(p[143]); return !i && !axis0 ? q : new THREE.Vector2((a.x + 2 * q.x + b.x) / 4, (a.y + 2 * q.y + b.y) / 4); });
  return p;
}
// The same curve in as few points as draw it: close together where it turns, far apart where it runs straight (never as if it turned less
// than `least`: one bent afterwards needs points to bend).
function sparse(p, least = 0.3) {
  const need = [0];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], z = p[Math.max(0, i - 2)], c = p[Math.min(p.length - 1, i + 1)], ds = a.distanceTo(b);
    const turn = Math.abs(Math.atan2((b.x - z.x) * (c.y - a.y) - (b.y - z.y) * (c.x - a.x), (b.x - z.x) * (c.x - a.x) + (b.y - z.y) * (c.y - a.y)));
    need.push(need[i - 1] + ds * Math.sqrt(Math.max(least, turn / Math.max(ds, 1e-6))));
  }
  const all = need[need.length - 1], n = Math.ceil(all * 15), out = [p[0].clone()];
  for (let k = 1, i = 1; k < n; k++) { const at = (k / n) * all; while (need[i] < at) i++; out.push(p[i - 1].clone().lerp(p[i], (at - need[i - 1]) / (need[i] - need[i - 1]))); }
  out.push(p[p.length - 1].clone()); return out;
}
function lathe(pts, cols = COLS) {
  const p = sparse(pts.length > 4 ? fair(pts) : new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(80)).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  p[0].x = 0; p[p.length - 1].x = 0;
  const g = new THREE.LatheGeometry(p, cols);
  g.computeVertexNormals();
  return g;
}
const BODY = {
  round: () => ball(),
  pear: () => lathe([[0, -0.95], [0.78, -0.9], [1.02, -0.58], [0.96, -0.18], [0.74, 0.25], [0.6, 0.6], [0.34, 0.88], [0, 0.95]]),
  pill: () => new THREE.CapsuleGeometry(0.66, 0.72, 24, 64),
  drop: () => lathe([[0, -0.95], [0.72, -0.86], [0.98, -0.45], [0.88, 0.05], [0.52, 0.55], [0.16, 0.98], [0, 1.12]]),
  dome: () => lathe([[0, -0.95], [0.88, -0.95], [1.0, -0.78], [1.0, -0.2], [0.86, 0.45], [0.5, 0.86], [0, 0.97]]),
  wide: () => { const g = ball(); g.scale(1.25, 0.8, 1.05); g.computeVertexNormals(); return g; },
  blob: () => {
    const g = ball(), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.07 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.3) + 0.05 * Math.sin(v.z * 2.7 + v.y * 1.9); v.multiplyScalar(k); if (v.y < -0.75) v.y = -0.75 - (v.y + 0.75) * 0.35; p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  },
  box: () => new RoundedBoxGeometry(1.75, 1.78, 1.5, 8, 0.38),
  // ---- body catalogue (operator: design the creatures first; every body takes the same face and any colour)
  egg: () => lathe([[0, -0.95], [0.7, -0.88], [0.92, -0.5], [0.9, 0.05], [0.72, 0.55], [0.4, 0.9], [0, 1.02]]),
  bean: () => {
    const g = new THREE.CapsuleGeometry(0.62, 0.7, 24, 64), pp = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); const k = v.y / 1.0; v.x += -0.2 * (1 - k * k) + 0.06; pp.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  },
  onion: () => lathe([[0, -0.9], [0.8, -0.8], [1.0, -0.35], [0.92, 0.15], [0.55, 0.55], [0.22, 0.85], [0.06, 1.1], [0, 1.18]]),
  gumdrop: () => lathe([[0, -0.9], [0.98, -0.9], [1.0, -0.75], [0.88, -0.1], [0.6, 0.5], [0.25, 0.85], [0, 0.92]]),
  bell: () => lathe([[0, -0.9], [1.05, -0.88], [1.0, -0.7], [0.78, -0.4], [0.66, 0.1], [0.58, 0.5], [0.35, 0.85], [0, 0.95]]),
  slime: () => lathe([[0, -0.9], [1.18, -0.88], [1.14, -0.68], [0.95, -0.32], [0.68, 0.06], [0.34, 0.3], [0, 0.36]]),
  mochi: () => lathe([[0, -0.75], [0.9, -0.72], [1.12, -0.45], [1.08, -0.05], [0.85, 0.35], [0.45, 0.6], [0, 0.66]]),
  peanut: () => lathe([[0, -0.95], [0.6, -0.88], [0.72, -0.6], [0.56, -0.26], [0.6, -0.1], [0.88, 0.3], [0.86, 0.7], [0.5, 0.98], [0, 1.05]]),
  can: () => lathe([[0, -0.92], [0.68, -0.92], [0.8, -0.8], [0.8, 0.7], [0.68, 0.82], [0, 0.82]]),
  onigiri: () => {
    const sh = new THREE.Shape(), r = 0.32, P = [[0, 1.0], [1.0, -0.78], [-1.0, -0.78]];
    // rounded triangle: straight edges, quadratic corners
    const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < 3; i++) { const a = P[(i + 2) % 3], b = P[i], c = P[(i + 1) % 3]; const lenAB = Math.hypot(b[0] - a[0], b[1] - a[1]), lenBC = Math.hypot(c[0] - b[0], c[1] - b[1]); const p1 = lerp2(b, a, r / lenAB), p2 = lerp2(b, c, r / lenBC); if (i === 0) sh.moveTo(...p1); else sh.lineTo(...p1); sh.quadraticCurveTo(b[0], b[1], ...p2); }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.75, bevelEnabled: true, bevelThickness: 0.32, bevelSize: 0.24, bevelSegments: 10, curveSegments: 24 });
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const m = mergeVertices(g, 1e-4); m.center(); m.computeVertexNormals(); return m;
  },
  // ---- character bodies: still "all head", with a few built-in parts (see Creature3D.buildFeatures)
  bear: () => { const g = ball(); g.scale(1.05, 0.95, 1); g.computeVertexNormals(); return g; },
  robot: () => new RoundedBoxGeometry(1.8, 1.62, 1.45, 8, 0.24),
  cat: () => lathe([[0, -0.95], [0.78, -0.88], [1.0, -0.45], [0.98, 0.1], [0.82, 0.55], [0.45, 0.85], [0, 0.9]]),
  bunny: () => lathe([[0, -0.95], [0.72, -0.88], [0.92, -0.5], [0.9, 0.05], [0.72, 0.55], [0.38, 0.86], [0, 0.92]]),
  frog: () => {
    const g = new THREE.SphereGeometry(1, 112, 80), pp = g.attributes.position, v = new THREE.Vector3();
    const bumps = [new THREE.Vector3(-0.48, 0.78, 0.42).normalize(), new THREE.Vector3(0.48, 0.78, 0.42).normalize()];
    for (let i = 0; i < pp.count; i++) {
      v.fromBufferAttribute(pp, i); const d = v.clone().normalize();
      let k = 1; for (const b of bumps) { const a = Math.acos(Math.min(1, d.dot(b))); k += 0.62 * Math.exp(-(a * a) / (2 * 0.27 * 0.27)); }
      v.multiplyScalar(k); v.x *= 1.22; v.y *= 0.74; if (v.y < -0.62) v.y = -0.62 - (v.y + 0.62) * 0.3; pp.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); return g;
  },
  mushroom: () => lathe([[0, -0.95], [0.66, -0.9], [0.8, -0.6], [0.8, -0.1], [0.7, 0.3], [0.5, 0.42], [0, 0.45]]),
  ghost: () => {
    // the sheet's hem turns in, so it has an edge to draw; its folds settle toward the sides, where the front ones would rise over the back
    // ones and show a scrap of the inside
    const prof = sparse(fair([[0.8, -0.5], [0.83, -0.72], [0.94, -0.82], [0.97, -0.5], [0.94, 0.1], [0.82, 0.55], [0.55, 0.88], [0.25, 1.02], [0, 1.05]], false), 3);
    prof[prof.length - 1].x = 0;
    const g = new THREE.LatheGeometry(prof, 144), pp = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); if (v.y < -0.45) { const u = Math.min(1, (-0.45 - v.y) / 0.37), k = u * u * (3 - 2 * u), side = (v.x * v.x) / (v.x * v.x + v.z * v.z); v.y += Math.sin(Math.atan2(v.z, v.x) * 5) * 0.11 * k * (1 - side ** 2); v.x *= 1 + 0.04 * k; v.z *= 1 + 0.04 * k; } pp.setXYZ(i, v.x, v.y, v.z); }
    g.userData.open = true; g.computeVertexNormals(); return g;
  },
  hood: () => {
    const g = lathe([[0, -0.95], [0.74, -0.86], [0.98, -0.45], [0.9, 0.05], [0.62, 0.5], [0.32, 0.95], [0.13, 1.32], [0, 1.5]]), pp = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); if (v.y > 0.3) { const k = (v.y - 0.3) / 1.2; v.x += 0.42 * k * k; v.y -= 0.12 * k * k * k; } pp.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  },
};
// eye placement per body: [y, x half-gap, size]
const EYES = { bear: [0.1, 0.36, 0.95], robot: [0.1, 0.4, 0.95, 0, 1.25], cat: [0.0, 0.37, 0.95], bunny: [0.05, 0.33, 0.9], frog: [0.66, 0.7, 0.74, 0, 1.1], mushroom: [-0.3, 0.3, 0.82, 0, 1.15], egg: [0.12, 0.33, 0.92], bean: [0.15, 0.27, 0.84, -0.12], onion: [-0.15, 0.35, 0.95], gumdrop: [-0.2, 0.37, 0.95], bell: [0.05, 0.29, 0.85], slime: [-0.3, 0.42, 0.85, 0, 1.15], mochi: [-0.05, 0.38, 0.95, 0, 1.15], peanut: [0.42, 0.3, 0.82], can: [0.0, 0.33, 0.95], onigiri: [-0.2, 0.33, 0.9], ghost: [0.3, 0.3, 0.95], hood: [-0.12, 0.31, 0.95], round: [0.08, 0.36, 1], pear: [-0.02, 0.31, 0.88], pill: [0.18, 0.3, 0.86], drop: [-0.12, 0.35, 0.95], wide: [0.0, 0.42, 1], dome: [0.05, 0.36, 1], blob: [0.06, 0.36, 0.98], box: [0.06, 0.38, 1] };

// half a sphere closed underneath, its rim a little rounded
const roundCap = (h = 1) => { const p = [new THREE.Vector2(0, 0), new THREE.Vector2(0.96, 0), new THREE.Vector2(0.985, 0.012)]; for (let i = 1; i <= 24; i++) { const a = 0.04 + (i / 24) * (Math.PI / 2 - 0.04); p.push(new THREE.Vector2(i === 24 ? 0 : Math.cos(a), Math.sin(a) * h)); } return new THREE.LatheGeometry(p, 64); };
// ---------- textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Extension registries. A module registers entries on import (see accessories.js); this file never names them.
//   ACCESSORY_BUILDERS[name] = { slot: 'head' | 'ears' | 'face', label, build(ctx) }
//   EYE_STYLES[name] = { label, draw({ g, cx, cy, R, iris, pupil, shade, tint, mix }) }  — paints the iris area
const ACCESSORY_BUILDERS = {};
//   ACTS[name] = { kind: 'mood' | 'work' | 'rest', label, dur (s, or null: loops), key (s: the still frame), build(K) }
const ACTS = {};
const OVER = 1; // the render layer of act effects drawn in front of the creature (Stage.draw, second pass)
const _Y = new THREE.Vector3(0, 1, 0);
const ROOTED = -0.14; // the line of a part that grows out of the head (an ear, a horn: drawn.js lineMat): none shows between the two at its root
/** Such a part, whole: drawn after the body's line, over it wherever the head itself does not hide it. By depth alone that line would cross
 *  its root in part, and come and go as the head turns: on a flat side seen on edge it runs from the front of the body to its back. */
const rooted = (m) => m.traverse((o) => { o.renderOrder = 2; Object.assign(o.material, { stencilWrite: true, stencilRef: WORN, stencilFunc: THREE.NotEqualStencilFunc }); });
/** A hat worn over the ears: none is drawn where it is, so its edge and its line run whole across them. By depth an ear and a hat's edge cut
 *  each other, and the cut wanders as the head turns. */
const WORN = 1, overEars = (m) => { m.traverse((o) => o.material && Object.assign(o.material, { stencilWrite: true, stencilRef: WORN, stencilZPass: THREE.ReplaceStencilOp })); return m; };

// ---------- eyes wide open (operator, 2026-11-03: "sometimes it looks stoned") ----------
// The resting gaze sits a little high in the eye; idle looks ahead and glances aside for under a second every few
// seconds; working looks down at its work with the lids up (the 2D 'focused' half-lid read as drowsy in 3D).
const GAZE_UP = 0.06;
const sstep3 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blink3 = (t, period, off) => (((t + off) % period) / period > 0.965 ? 1 : 0);
const STATES3D = {
  idle: (t) => {
    const P = 5.4, k = t % P, n = Math.floor(t / P), side = [1, -1, 1, 0][n % 4], gl = sstep3(3.4, 3.55, k) * (1 - sstep3(4.25, 4.4, k));
    return { expr: 'neutral', gx: 0.5 * side * gl, gy: -0.12 * gl * (n % 3 === 2 ? 1 : 0), lid: 0, blink: blink3(t, 4.2, 0.5), breathe: Math.sin(t * 1.6) * 0.012 };
  },
  // the voice shows in the mouth and a slight squash, never in the pupils (pupils pulsing read as dazed)
  listening: (t, lvl) => ({ expr: 'neutral', gx: 0, gy: 0.04, pr: 1.06, sy: 1.04, lid: 0, blink: blink3(t, 5.5, 2), tilt: Math.sin(t * 0.7) * 3, dy: -2, breathe: lvl * 0.025 }),
  speaking: (t, lvl) => ({ expr: 'happy', bot: 0.16 + lvl * 0.08, gx: Math.sin(t * 0.9) * 0.15, gy: 0, blink: blink3(t, 3.6, 0.2), squash: lvl * 0.045, dy: -lvl * 2.5 }),
  working: (t) => { const p = (t * 0.7) % 1; return { expr: 'neutral', gx: -0.45 + 0.9 * (p < 0.85 ? p / 0.85 : 1 - (p - 0.85) / 0.15), gy: 0.35, lid: 0, blink: blink3(t, 5, 3), breathe: Math.sin(t * 2) * 0.006 }; },
};
const EYE_STYLES = {};
let EYE_STYLE = null; // set per creature while building/posing (a shortcut of the reference: the eye's texture has no spec in scope)
const eyeTexCache = new Map();
// A painted eye, for what the shader's own iris (drawn.js) does not draw: an eye style, a reaction. Equirectangular: the iris is centred
// where the sphere's +z pole maps (u=.25, v=.5), its radius drawn.js's.
function eyeTex(iris, pupil, kind) {
  const key = [iris, pupil.toFixed(2), kind, EYE_STYLE || ''].join('|');
  if (eyeTexCache.has(key)) return eyeTexCache.get(key);
  const t = canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = '#f7f1ea'; g.fillRect(0, 0, W, H);
    const cx = W * 0.25, cy = H * 0.5, R = W * 0.122; // a big iris fills the eye (cute, alert)
    if (kind === 'heart') {
      g.save(); g.translate(cx, cy + R * 0.1); g.scale(R / 11, R / 11); g.fillStyle = '#e5486b';
      g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-6, 3, -11, 0, -11, -5); g.bezierCurveTo(-11, -9, -8, -11, -5.5, -11); g.bezierCurveTo(-3, -11, -1, -9.5, 0, -7.5); g.bezierCurveTo(1, -9.5, 3, -11, 5.5, -11); g.bezierCurveTo(8, -11, 11, -9, 11, -5); g.bezierCurveTo(11, 0, 6, 3, 0, 8); g.fill(); g.restore();
    } else if (kind === 'x') {
      g.strokeStyle = '#1a1220'; g.lineWidth = R * 0.32; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - R * 0.7, cy - R * 0.7); g.lineTo(cx + R * 0.7, cy + R * 0.7); g.moveTo(cx + R * 0.7, cy - R * 0.7); g.lineTo(cx - R * 0.7, cy + R * 0.7); g.stroke();
    } else if (kind === 'spiral') {
      g.strokeStyle = '#1a1220'; g.lineWidth = R * 0.16; g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = i * 0.32, r = i * R * 0.016; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke();
    } else EYE_STYLES[EYE_STYLE].draw({ g, W, H, cx, cy, R, iris, pupil, shade, tint, mix });
  });
  eyeTexCache.set(key, t);
  return t;
}
const blushTex = () => canvasTex(128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(240,110,135,.85)'); gr.addColorStop(1, 'rgba(240,110,135,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });

// ---------- temperament ----------
// Personality through the eyes: a seeded resting pose (lids, brow tilt, pupil size, gaze habit, head tilt)
// added on top of whatever state or expression is playing. Asymmetry is where most of the character is.
const TEMPERS = {
  calm: { lid: 0.1 },
  curious: { head: 8, gx: 0.2, gy: -0.15, pr: 1.1, L: { sy: 1.1 }, R: { lid: 0.2, tilt: 8, sy: 0.92 } },
  sleepy: { lid: 0.42, tilt: -7, gy: 0.18, pr: 0.95, head: -4 },
  grumpy: { lid: 0.3, tilt: 17, pr: 0.82, gy: 0.05 },
  shy: { lid: 0.18, gx: -0.45, gy: 0.35, pr: 1.15, head: -7 },
  cheeky: { head: 5, gx: 0.3, L: { lid: 0.34, tilt: 10 }, R: { lid: 0.04 } },
  excited: { sy: 1.08, sx: 1.04, pr: 1.3, gy: -0.1 },
};
const TEMPER_NAMES = Object.keys(TEMPERS);

// ---------- creature ----------
const ray = new THREE.Raycaster();
function surface(mesh, origin, dir) {
  ray.set(origin, dir.clone().normalize());
  const hit = (Array.isArray(mesh) ? ray.intersectObjects(mesh, false) : ray.intersectObject(mesh, false))[0];
  if (!hit) return null;
  const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  return { p: hit.point.clone(), n: nrm };
}

export class Creature3D {
  constructor(spec) {
    this.spec = spec;
    EYE_STYLE = spec.eyeStyle || null;
    const fill = spec.color || '#f2cf5b', accent = spec.accent || '#5aa9e6';
    const line = lineOf(fill);
    this.root = new THREE.Group();
    // sq: squash and stretch, scaled about the feet (pose); fixed: act props that stay put while the body hops or shakes
    this.sq = new THREE.Group(); this.root.add(this.sq);
    this.pivot = new THREE.Group(); this.sq.add(this.pivot);
    // fixed: props that stay put while the body hops and turn with the creature's facing (its yaw, not the gaze);
    // ground: the scene in front (the desk), which neither hops nor turns
    this.fixed = new THREE.Group(); this.root.add(this.fixed);
    this.ground = new THREE.Group(); this.root.add(this.ground); this.deep = false;
    this.layers = {};
    this.colors = { fill, accent, line };
    const bodyKey = spec.body || 'round';
    const geo = BODY[bodyKey]();
    geo.computeBoundingBox();
    const minY = geo.boundingBox.min.y;
    this.minY = minY;
    this.skin = mat(bodyKey === 'mushroom' ? mix(fill, '#f3e6d0', 0.9) : fill);
    if (bodyKey === 'peanut') this.skin.uniforms.uUnder.value = 0.4; // (its head overhangs its waist)
    const body = new THREE.Mesh(geo, this.skin); body.castShadow = true; body.receiveShadow = true;
    this.pivot.add(body); this.body = body;
    const slab = ['box', 'robot', 'onigiri'].includes(bodyKey);
    geo.userData.sits = slab ? 0.04 : -0.02; // (a flat side's, in front of what it lies against)
    const edge = outline(body, line, 0.032); edge.renderOrder = 1; edge.material.depthWrite = false; // (last but for what grows out of it: rooted)
    body.updateMatrixWorld(true);
    // markings
    if (spec.marking === 'belly') {
      // belly: a lighter flattened sphere sunk into the front of the body
      const patch = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat(tint(fill, 0.5)));
      const s = surface(body, new THREE.Vector3(0, -0.7, 5), new THREE.Vector3(0, 0, -1));
      if (s) { patch.position.copy(s.p).addScaledVector(s.n, -0.28); patch.scale.set(0.62, 0.34, 0.3); patch.lookAt(s.p.clone().add(s.n)); this.pivot.add(patch); }
    }
    if (spec.marking === 'spots') {
      [[-0.6, 0.25], [0.62, -0.1], [0.4, -0.5], [-0.45, -0.45]].forEach(([x, y], i) => {
        const s = surface(body, new THREE.Vector3(x, y, 5), new THREE.Vector3(-x * 0.4, 0, -1)); if (!s) return;
        const d = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat(shade(fill, 0.2)));
        d.position.copy(s.p).addScaledVector(s.n, -0.05); d.scale.set(0.11 + i * 0.015, 0.11 + i * 0.015, 0.07); d.lookAt(s.p.clone().add(s.n)); this.pivot.add(d);
      });
    }
    // eyes
    const [ey0, ex0, esz, fx0 = 0, esMax = 9] = EYES[bodyKey];
    const es = Math.min(spec.eyeScale || 1, esMax); // > 1: Void-like big eyes that take most of the face
    const ey = ey0 + (es - 1) * 0.1 * esz, ex = ex0 * (1 + (es - 1) * 0.5);
    const eyeSet = { rx: (spec.eyeRx || 20) / 20, ry: (spec.eyeRy || 30) / 30, gap: (spec.eyeGap || 0) / 60, lean: spec.lean != null ? spec.lean : 7 };
    this.eyes = {};
    this.iris = spec.iris || '#4f8a6a';
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? -1 : 1;
      const x = fx0 + sx * (ex + eyeSet.gap);
      const s = surface(body, new THREE.Vector3(x, ey, 5), new THREE.Vector3(0, 0, -1));
      const anchor = new THREE.Group();
      anchor.position.copy(s.p);
      const n = s.n.clone().lerp(new THREE.Vector3(0, 0, 1), 0.55).normalize();
      anchor.lookAt(s.p.clone().add(n));
      anchor.rotateZ(THREE.MathUtils.degToRad(-sx * eyeSet.lean));
      this.pivot.add(anchor);
      const shape = new THREE.Group(); // non-uniform scale: the oval
      const W = 0.26 * esz * eyeSet.rx * es, H = 0.37 * esz * eyeSet.ry * es, D = 0.12 * esz * (1 + (es - 1) * 0.5);
      shape.scale.set(W, H, D);
      shape.position.z = -D * 0.45;
      anchor.add(shape);
      const ballMat = mat('#ffffff', { shadow: '#f1eef6' });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), ballMat); ball.castShadow = false; ball.receiveShadow = true;
      shape.add(ball);
      // lids share the skin; hemispheres slightly larger than the eyeball
      const lids = lidMat(this.skin, anchor, body, 1.5 * W, 1.5 * H);
      const lidT = new THREE.Mesh(new THREE.SphereGeometry(1.07, 56, 12, 0, Math.PI * 2, 0, Math.PI / 2), lids);
      const lidB = new THREE.Mesh(new THREE.SphereGeometry(1.06, 56, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lids);
      lidT.rotation.order = lidB.rotation.order = 'ZYX';
      // the eye casts no shadow on the face: under a lowered or raised lid it read as a dark patch, an eye bag
      lidT.castShadow = lidB.castShadow = false; lidT.receiveShadow = lidB.receiveShadow = true;
      // an ink stroke along the upper lid's rim: only seen where the lid crosses the eye, it makes squints and brows read
      // front half of the rim only (the back half would show as stray arcs around the eye)
      // the lower lid has none: with a rim, a raised lower lid read as an eye bag (operator, 2026-11-03)
      const rim = new THREE.Mesh(stroke(1.06, 0.078, 0.066, Math.PI), flat(line, 0.02)); rim.rotation.x = Math.PI / 2; lidT.add(rim); lidT.userData.rim = rim;
      shape.add(lidT, lidB);
      // catchlight (fixed to the anchor, does not roll with the eyeball)
      const glint = new THREE.Mesh(new THREE.CircleGeometry(0.052 * esz, 32), flat(0xffffff));
      glint.position.set(W * 0.3, H * 0.34, D * 0.82); anchor.add(glint);
      // a second, small catchlight low on the other side: two highlights read lively and wet, one reads blank
      const g2 = new THREE.Mesh(new THREE.CircleGeometry(0.022 * esz, 20), glint.material); g2.position.set(-W * 0.26, -H * 0.2, D * 0.8); glint.add(g2); g2.position.sub(glint.position);
      // closed eyes (blink, joy, proud) read as a curved ink stroke, not as shut lids — as in the 2D sheets
      const closed = new THREE.Mesh(stroke(W * 0.95, 0.03, 0.03, Math.PI * 0.8, 0.3), flat(line));
      closed.rotation.z = Math.PI / 2 - Math.PI * 0.4; closed.position.set(0, -H * 0.35, D * 0.2); closed.visible = false; anchor.add(closed);
      this.eyes[side] = { anchor, shape, ball, lidT, lidB, glint, closed, lids, W, H, D };
    }
    // cheeks
    if (spec.cheeks !== false) {
      const bt = blushTex();
      for (const sx of [-1, 1]) {
        const s = surface(body, new THREE.Vector3(sx * (ex + 0.24), ey - 0.3 * esz, 5), new THREE.Vector3(0, 0, -1)); if (!s) continue;
        const c = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, opacity: 0.65 }));
        c.position.copy(s.p).addScaledVector(s.n, 0.006); c.lookAt(s.p.clone().add(s.n)); c.scale.set(1, 0.62, 1); this.pivot.add(c);
      }
    }
    const mouthY = ey - 0.37 * esz * eyeSet.ry * es - 0.11 * esz;
    this.face = { ey, ex, esz, es, fx0, mouthY, minY, eyeW: 0.26 * esz * eyeSet.rx * es, eyeH: 0.37 * esz * eyeSet.ry * es };
    this.buildFeatures(spec.parts || [], fill, accent, line, this.face);
    // mouth anchor
    {
      const s = surface(this.mouthTarget || body, new THREE.Vector3(fx0, mouthY, 5), new THREE.Vector3(0, 0, -1));
      this.mouth = new THREE.Group(); this.mouth.position.copy(s.p); this.mouth.lookAt(s.p.clone().add(s.n.clone().lerp(new THREE.Vector3(0, 0, 1), 0.4)));
      this.pivot.add(this.mouth);
      const dark = flat(line, 0.09);
      const kind = spec.mouth || 'smile';
      this.mouthLine = new THREE.Group();
      const arc = (r, a, x) => { const m = new THREE.Mesh(stroke(r, 0.0125, 0.0125, a, 0.35), dark); m.rotation.z = -Math.PI / 2 - a / 2; m.position.x = x; m.position.y = r * 0.55; return m; };
      if (kind === 'cat') { this.mouthLine.add(arc(0.05, Math.PI * 0.85, -0.05), arc(0.05, Math.PI * 0.85, 0.05)); }
      else { this.mouthLine.add(arc(0.09, Math.PI * 0.6, 0)); }
      if (kind === 'fang') { const f = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 8), flat(0xffffff, 0.1)); f.rotation.z = Math.PI; f.position.set(0.035, -0.02, 0.005); this.mouthLine.add(f); }
      this.mouth.add(this.mouthLine);
      this.mouthOpen = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), flat('#3d1626', 0.09));
      this.mouthOpen.position.z = -0.01; this.mouth.add(this.mouthOpen);
      // a big open grin (st.grin): a half disc with a flat top, an ink rim and a tongue
      this.mouthGrin = new THREE.Group(); this.mouthGrin.visible = false; this.mouth.add(this.mouthGrin);
      const half = new THREE.CircleGeometry(1, 40, Math.PI, Math.PI);
      const rimG = new THREE.Mesh(half, dark); rimG.scale.set(0.2, 0.16, 1); rimG.position.set(0, 0.045, -0.004); this.mouthGrin.add(rimG);
      const inG = new THREE.Mesh(half, flat('#3d1626', 0.09)); inG.scale.set(0.172, 0.135, 1); inG.position.set(0, 0.032, 0); this.mouthGrin.add(inG);
      const tongue = new THREE.Mesh(new THREE.CircleGeometry(1, 32), flat('#e8607a', 0.09)); tongue.scale.set(0.085, 0.045, 1); tongue.position.set(0, -0.07, 0.002); this.mouthGrin.add(tongue);
    }
    // accessory
    if (spec.accessory) this.buildAccessory(spec.accessory, fill, accent, line);
    // floor and listening glow are handled by the stage
    this.state = {};
  }

  // Parts that turn a plain body into a 'species' — usable on ANY body (operator, answer 17): ears, muzzle,
  // whiskers, robot bits, a little mushroom. Any other name falls back to the accessory catalogue (a leaf, a hat…).
  buildFeatures(parts, fill, accent, line, f) {
    const P = this.pivot, body = this.body, has = (k) => parts.includes(k);
    const add = (geo, color, pos, opts = {}) => { const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, opts) : color); m.castShadow = m.receiveShadow = true; if (pos) m.position.set(...pos); outline(m, line, opts.ol || 0.024); P.add(m); return m; };
    const on = (x, y, z) => surface(body, new THREE.Vector3(x * 5, y * 5, z * 5), new THREE.Vector3(-x, -y, -z));
    const orient = (m, s, up = 0.45) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.n.clone().lerp(new THREE.Vector3(0, 1, 0), up).normalize()); m.quaternion.copy(q); return q; };
    const inner = mix(fill, '#ffd6dc', 0.55), grown = (geo) => { geo.userData.sits = ROOTED; return geo; };
    if (has('bear-ears')) {
      for (const sx of [-1, 1]) { const s = on(sx * 0.62, 0.78, 0.0); if (!s) continue; const e = add(grown(new THREE.SphereGeometry(0.27, 40, 24)), fill); e.scale.set(1, 1, 0.62); orient(e, s, 0.2); e.position.copy(s.p).addScaledVector(s.n, 0.06); const i = add(new THREE.CircleGeometry(0.15, 32), inner, null, { ol: 0 }); i.position.copy(e.position).add(new THREE.Vector3(0, 0, 0.17)); rooted(e); rooted(i); }
    }
    if (has('muzzle')) {
      // muzzle: a lighter oval; the mouth sits on it
      const s = surface(body, new THREE.Vector3(f.fx0, f.mouthY + 0.02, 5), new THREE.Vector3(0, 0, -1));
      if (s) { const m = add(Object.assign(new THREE.SphereGeometry(1, 40, 24), { userData: { sits: -0.25 } }), mix(fill, '#fff3e0', 0.55), null, { ol: 0.018 }); m.position.copy(s.p).addScaledVector(s.n, -0.06); m.scale.set(0.26, 0.17, 0.14); m.lookAt(s.p.clone().add(s.n)); m.updateMatrixWorld(true); this.mouthTarget = [m, body];
        const nose = add(new THREE.SphereGeometry(1, 24, 16), '#3a2a2e', null, { ol: 0, pull: 0.1 }); nose.scale.set(0.065, 0.045, 0.04); nose.position.copy(s.p).addScaledVector(s.n, 0.07).add(new THREE.Vector3(0, 0.07, 0)); }
    }
    if (has('robot-bits')) {
      const top = on(0, 1, 0); const T = top ? top.p.y : 0.8;
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 12), shade(fill, 0.45), [0, T + 0.16, 0]);
      add(new THREE.SphereGeometry(0.09, 24, 16), accent, [0, T + 0.36, 0], { emissive: accent });
      for (const sx of [-1, 1]) { const sd = on(sx, 0.02, 0), bx = sd ? sd.p.x - sx * 0.03 : sx * 0.93; const b = add(new THREE.SphereGeometry(0.22, 32, 16), shade(fill, 0.3), [bx, 0.02, 0]); b.scale.set(0.62, 1, 1); add(new THREE.SphereGeometry(0.07, 16, 12), accent, [bx + sx * 0.15, 0.02, 0], { ol: 0, emissive: accent }); }
    }
    for (const kind of ['cat', 'bunny'].filter((k) => has(k + '-ears'))) {
      for (const sx of [-1, 1]) {
        const s = on(sx * 0.5, 0.86, 0.05); if (!s) continue;
        const geo = kind === 'cat' ? lathe([[0, -0.24], [0.26, -0.22], [0.18, -0.02], [0.08, 0.16], [0.025, 0.23], [0, 0.245]], 40) : new THREE.CapsuleGeometry(0.13, 0.62, 8, 24);
        const e = add(grown(geo), fill); e.scale.set(1, 1, 0.55); const q = orient(e, s, kind === 'cat' ? 0.35 : 0.6);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q); e.position.copy(s.p).addScaledVector(up, kind === 'cat' ? 0.12 : 0.4);
        if (kind === 'bunny') e.rotateZ(-sx * 0.12);
        const i = new THREE.Mesh(kind === 'cat' ? new THREE.CircleGeometry(0.1, 3) : new THREE.CapsuleGeometry(0.06, 0.42, 6, 16), mat(inner)); i.scale.set(1, kind === 'cat' ? 1.5 : 1, 0.2); i.rotation.z = kind === 'cat' ? Math.PI / 2 : 0; i.position.set(0, kind === 'cat' ? -0.02 : 0.02, kind === 'bunny' ? 0.128 : 0.115); e.add(i); rooted(e);
      }
    }
    if (has('whiskers')) for (const sx of [-1, 1]) {
      const sw = surface(body, new THREE.Vector3(sx * (f.ex + 0.3), f.mouthY + 0.03, 5), new THREE.Vector3(0, 0, -1)); if (!sw) continue;
      for (const k of [0, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), new THREE.MeshBasicMaterial({ color: line })); w.rotation.z = Math.PI / 2 + sx * (0.08 - k * 0.16); w.position.copy(sw.p).add(new THREE.Vector3(sx * 0.1, -k * 0.06, 0.02)); P.add(w); }
    }
    if (has('mushroom-sprout')) {
      // a little mushroom growing from the head, like the leaf (the big cap read as stuck on)
      const top = on(0, 1, 0), T = top ? top.p.y : 0.9, m = new THREE.Group(); m.position.set(0.1, T - 0.05, 0); m.rotation.z = -0.2; m.scale.setScalar(1.5); P.add(m);
      const stem = new THREE.Mesh(lathe([[0, 0], [0.085, 0.0], [0.07, 0.12], [0.075, 0.22], [0, 0.24]], 28), mat('#f3e6d0')); outline(stem, line, 0.016); stem.castShadow = true; m.add(stem);
      const cg = roundCap(0.72); cg.scale(0.22, 0.22 / 0.72, 0.22); cg.translate(0, -0.03, 0);
      const cap = new THREE.Mesh(cg, mat(accent)); cap.scale.set(1, 0.72, 1); cap.position.y = 0.17; outline(cap, line, 0.018); cap.castShadow = true; m.add(cap);
      // the spots are patches of the cap itself, so they turn over its edge with it
      for (const [x, y, z, r] of [[-0.02, 0.62, 0.8, 0.26], [-0.85, 0.42, 0.55, 0.2], [0.8, 0.5, 0.5, 0.21], [0.25, 1, 0.1, 0.2]]) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(1.012, 32, 8, 0, Math.PI * 2, 0, r), mat('#fbf5ea')), o = new THREE.Group(); d.quaternion.setFromUnitVectors(_Y, new THREE.Vector3(x, y, z).normalize()); d.receiveShadow = true;
        o.scale.set(0.22, 0.158, 0.22); o.position.y = 0.148; o.add(d); m.add(o);
      }
    }
    for (const name of parts) if (!['bear-ears', 'muzzle', 'robot-bits', 'cat-ears', 'bunny-ears', 'whiskers', 'mushroom-sprout'].includes(name)) this.buildAccessory(name, fill, accent, line);
  }

  buildAccessory(name, fill, accent, line) {
    const top = surface(this.body, new THREE.Vector3(0, 5, 0.1), new THREE.Vector3(0, -1, 0));
    const T = top ? top.p.y : 1;
    const g = new THREE.Group(); this.pivot.add(g);
    const add = (geo, color, pos, rot, scl, opts) => { const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, opts) : color); m.castShadow = true; m.receiveShadow = true; if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl); outline(m, line, 0.02); g.add(m); return m; };
    const onSurf = (x, y, z) => surface(this.body, new THREE.Vector3(x * 5, y * 5, z * 5), new THREE.Vector3(-x, -y, -z));
    const ext = ACCESSORY_BUILDERS[name];
    if (ext) {
      const side = surface(this.body, new THREE.Vector3(5, 0.1, 0), new THREE.Vector3(-1, 0, 0));
      ext.build({ THREE, group: g, add, onSurf, T, width: side ? side.p.x : 0.9, fill, accent, line,
        surface: (origin, dir) => surface(this.body, origin, dir), mat, addOutline: (m, t) => outline(m, line, t), overEars,
        eyes: this.eyes, face: this.face, body: this.body, lathe, shade, tint, mix, canvasTex });
      return;
    }
    switch (name) {
      case 'horns': {
        for (const sx of [-1, 1]) {
          const s = onSurf(sx * 0.5, 0.86, 0.05); if (!s) continue;
          const q = new THREE.Quaternion().setFromUnitVectors(_Y, s.n.clone().lerp(_Y, 0.45).normalize());
          const geo = lathe([[0, -0.18], [0.09, -0.17], [0.06, 0], [0.025, 0.14], [0, 0.18]], 32), m = (geo.userData.sits = ROOTED, add(geo, '#f1e6cc'));
          m.quaternion.copy(q); m.position.copy(s.p).addScaledVector(_Y.clone().applyQuaternion(q), 0.17); rooted(m);
        }
        break;
      }
      case 'cap': {
        // closed underneath, its brim a soft visor dipping forward
        add(roundCap(), accent, [0, T - 0.24, 0], null, [0.74, 0.5, 0.74]);
        // where the cap comes out of the head in front (on a wide head, above its own rim): the visor starts there
        let y = T - 0.235, z = 0.74;
        for (let i = 0; i <= 20; i++) { const q = i * 0.02, f = surface(this.body, new THREE.Vector3(0, T - 0.24 + q, 5), new THREE.Vector3(0, 0, -1)), cz = 0.74 * Math.sqrt(Math.max(0, 1 - (q / 0.5) ** 2)); y = T - 0.235 + q; z = cz; if (!f || f.p.z < cz) break; }
        add(Object.assign(new THREE.SphereGeometry(1, 56, 20), { userData: { sits: 0.02 } }), shade(accent, 0.2), [0, y + 0.08, z - 0.3], [0.2, 0, 0], [0.5, 0.045, 0.52]);
        break;
      }
      case 'party': add(new THREE.ConeGeometry(0.24, 0.6, 32), accent, [0.05, T + 0.24, 0], [0, 0, -0.15]); add(new THREE.SphereGeometry(0.07, 16, 12), '#ffd34d', [0.1, T + 0.56, 0]); break;
      case 'glasses': {
        for (const side of ['L', 'R']) { const e = this.eyes[side]; const r = new THREE.Mesh(new THREE.TorusGeometry(Math.max(e.W, e.H) * 1.05, 0.022, 10, 48), mat('#2a2230')); r.position.z = e.D * 0.9; e.anchor.add(r); }
        break;
      }
      case 'star': {
        const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.09 : 0.2; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        add(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }), '#f3c24a', [0, T + 0.22, -0.03]);
        break;
      }
    }
  }

  // ---- acts: what the creature acts out, with toon effects around it (registered by acts.js in ACTS).
  // Two layers: 'base' (a working style or a pastime, under the state) and 'mood' (a reaction overlay that wins).
  // An act builds its meshes once (build(K)) and returns frame(a, st): it animates them and returns pose overrides
  // (any pose field, plus expr and eyeStyle). a = { k: seconds since start, dur, hold, env: 0..1 pop in/out, still }.
  setAct(layer, name, opts = {}) {
    const old = this.layers[layer];
    if (old) for (const g of old.groups) { if (g.parent) g.parent.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
    delete this.layers[layer];
    this.hasOver = Object.values(this.layers).some((x) => x.groups.some((g) => g.userData.over));
    const def = name && ACTS[name]; if (!def) return null;
    const K = this.actKit(), inst = def.build(K, opts) || {};
    // everything an act draws is in front of the creature (overlay pass), except what asks to be behind (back())
    for (const g of K.groups) { g.userData.act = true; g.userData.over = !g.userData.behind; if (g.userData.over) g.traverse((o) => o.layers.set(this.deep && g.userData.anchor !== 'ground' ? 0 : OVER)); }
    const L = (this.layers[layer] = { name, def, inst, groups: K.groups, t0: null, hold: !!opts.hold, dur: opts.dur !== undefined ? opts.dur : def.dur });
    this.hasOver = Object.values(this.layers).some((x) => x.groups.some((g) => g.userData.over));
    return L;
  }
  act(layer) { return this.layers[layer] ? this.layers[layer].name : null; }
  // Facing the viewer, effects and props are drawn over the creature (nothing can slip behind an ear or a hat).
  // Turned past ~35°, they are drawn with depth, so what goes round the side can go behind the body.
  setDeep(deep) {
    if (this.deep === deep) return; this.deep = deep;
    for (const L of Object.values(this.layers)) for (const g of L.groups) if (g.userData.over && g.userData.anchor !== 'ground') g.traverse((o) => o.layers.set(deep ? 0 : OVER));
  }
  // Runs the layers for this frame: animates their meshes and folds their pose overrides into st (mood last).
  // Returns { expr, eyeStyle } and lists the layers that just ended in this.ended.
  actFrame(t, still, st, lvl = 0) {
    const out = { expr: null, eyeStyle: undefined }; this.ended = [];
    // every layer (base, the desk, the cogs, the microphone…), the mood last so it wins
    const order = Object.keys(this.layers).filter((l) => l !== 'mood').concat(this.layers.mood ? ['mood'] : []);
    for (const layer of order) {
      const A = this.layers[layer]; if (!A) continue;
      if (A.t0 == null) A.t0 = t;
      const k = still ? A.keyAt ?? A.def.key ?? 1 : t - A.t0, dur = A.dur;
      if (!still && dur && !A.hold && k > dur) { this.setAct(layer, null); this.ended.push(layer); continue; }
      const open = !dur || A.hold || still ? 1 : Math.min(1, (dur - k) / 0.35);
      const a = { k, dur, hold: A.hold || !dur, still, lvl, env: still ? 1 : Math.max(0, Math.min(1, k / 0.3, open)) };
      const p = A.inst.frame ? A.inst.frame(a, st) : null;
      if (p) { const { expr, eyeStyle, ...rest } = p; Object.assign(st, rest); if (expr) out.expr = expr; if (eyeStyle !== undefined) out.eyeStyle = eyeStyle; }
    }
    return out;
  }
  // The kit an act builds with: anchors, the creature's measures and its materials.
  actKit() {
    const c = this, groups = [], { fill, accent, line } = this.colors;
    const anchors = { head: this.pivot, float: this.root, fixed: this.fixed, ground: this.ground };
    const group = (to = 'float') => { const g = new THREE.Group(); (anchors[to] || to).add(g); g.userData.anchor = typeof to === 'string' ? to : 'other'; groups.push(g); return g; };
    // gaze toward a point in the creature's own frame (where 'fixed' props live, turning with it): the angles the
    // eyes and the head share (eyeball roll 0.75 / 0.62, head turn 0.42 / 0.22, per unit of gx / gy). turn: for a
    // point that does not turn with the creature (the desk), the creature's current yaw.
    const eyeC = this.eyes.L.anchor.position.clone().add(this.eyes.R.anchor.position).multiplyScalar(0.5), Yax = new THREE.Vector3(0, 1, 0);
    const look = (pt, turn = 0) => {
      const q = turn ? pt.clone().applyAxisAngle(Yax, -turn) : pt, dx = q.x - eyeC.x, dy = q.y - eyeC.y, dz = Math.max(0.05, q.z - eyeC.z);
      // moderate: the head turns toward the target too, and a pupil at the rim reads blank (operator: "stoned")
      const cl = (v, m) => m * Math.tanh(v / m); // soft: near the limit the eyes still move (a hard clamp froze them on the far page)
      return { gx: cl(Math.atan2(dx, dz) / 1.17, 0.5), gy: cl(Math.atan2(-dy, Math.hypot(dx, dz)) / 0.84, 0.62) };
    };
    const fx = group; // drawn in front of the creature (every act group is, by default)
    const back = (to = 'float') => { const g = group(to); g.userData.behind = true; return g; }; // drawn with the creature, so it can be behind it
    // the creature's real extent (body, eyes, ears, hats…), not counting act groups
    const box = new THREE.Box3(); this.pivot.updateMatrixWorld(true);
    const isAct = (o) => { for (let q = o; q; q = q.parent) if (q.userData.act) return true; return false; };
    // measured in the creature's rest frame (not the current head turn or hop), so what is placed by it does not move
    const inv = this.pivot.matrixWorld.clone().invert(), mtx = new THREE.Matrix4();
    this.pivot.traverse((o) => { if (!o.isMesh || o.userData.outline || !o.visible || isAct(o)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(mtx.multiplyMatrices(inv, o.matrixWorld))); });
    const hit = (o, d) => surface(c.body, o, d);
    const top = hit(new THREE.Vector3(0, 5, 0.1), new THREE.Vector3(0, -1, 0)), side = hit(new THREE.Vector3(5, this.face.ey, 0), new THREE.Vector3(-1, 0, 0));
    const ownMat = (m) => { m.userData.own = true; return m; };
    // a mesh in the drawing's material (or a flat colour with basic: true), with its line unless ol: 0
    const mesh = (geo, color, o = {}) => {
      const m = new THREE.Mesh(geo, typeof color === 'string' ? (o.basic ? ownMat(new THREE.MeshBasicMaterial({ color, transparent: o.opacity != null, opacity: o.opacity ?? 1, depthWrite: o.opacity == null, side: o.side || THREE.FrontSide })) : mat(color, o)) : color);
      m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false;
      outline(m, o.ink || line, o.ol ?? 0.02);
      if (o.pos) m.position.set(...o.pos); if (o.rot) m.rotation.set(...o.rot);
      (o.to || group()).add(m); return m;
    };
    return {
      THREE, groups, group, mesh, hit, fill, accent, line, spec: c.spec, face: c.face, eyes: c.eyes, body: c.body,
      pts: () => (c._pts ??= (() => { const out = [], v = new THREE.Vector3(); this.pivot.traverse((o) => { if (!o.isMesh || o.userData.outline || !o.visible || isAct(o)) return; const pa = o.geometry.attributes.position, st2 = Math.max(1, Math.floor(pa.count / 3000)); mtx.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < pa.count; i += st2) { v.fromBufferAttribute(pa, i).applyMatrix4(mtx); out.push(v.x, v.y, v.z); } }); return out; })()),
      T: top ? top.p.y : 1, W: side ? side.p.x : 0.9, minY: c.minY, bb: c.body.geometry.boundingBox, fx, back, gaze: look, eyeC, top: Math.max(box.max.y, top ? top.p.y : 1), box,
      front: (y, x = 0) => { const h = hit(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1)); return h ? h.p.z : 0.5; },
      mat, lathe, canvasTex, shade, tint, mix,
      own: ownMat, has: (part) => (c.spec.parts || []).includes(part) || c.spec.accessory === part,
    };
  }

  // apply a pose (same parameters as the SVG generator: gaze, pupil, lids, head)
  pose(st, exName, lvl) {
    EYE_STYLE = this.eyeOverride !== undefined ? this.eyeOverride : this.spec.eyeStyle || null; // acts may swap the eyes (stars, hearts)
    const ex = EXPR[exName];
    const eyeFor = (side) => {
      const e = Object.assign({}, ex[side]);
      for (const k of ['gx', 'gy']) if (st[k] != null && e.kind === 'oval') e[k] = st[k];
      if (st.pr != null) e.pr *= st.pr;
      if (st.sy != null) e.sy *= st.sy;
      if (st.lid != null) e.lid = st.lid;
      if (st['lid' + side] != null) e.lid = st['lid' + side];
      if (st['tilt' + side] != null) e.tilt = st['tilt' + side];
      if (st.bot != null && e.kind === 'oval') e.bot = st.bot;
      if (st.blink && e.kind === 'oval') e.kind = 'line';
      if (this.spec.lidRest && e.kind === 'oval' && e.lid < this.spec.lidRest) e.lid = this.spec.lidRest;
      return e;
    };
    const T = TEMPERS[this.spec.temper] || null;
    let gxs = 0, gys = 0;
    for (const side of ['L', 'R']) {
      const e = eyeFor(side), E = this.eyes[side], sx = side === 'L' ? 1 : -1;
      if (T && e.kind === 'oval') {
        const t = Object.assign({}, T, T[side] || {});
        e.lid = Math.min(0.85, Math.max(0, e.lid + (T.lid || 0) + ((T[side] || {}).lid || 0)));
        e.tilt = (e.tilt || 0) + (T.tilt || 0) + ((T[side] || {}).tilt || 0);
        e.pr *= t.pr || 1; e.sy *= (T.sy || 1) * ((T[side] || {}).sy || 1); e.sx *= T.sx || 1;
        e.gx = Math.max(-0.85, Math.min(0.85, (e.gx || 0) + (T.gx || 0))); e.gy = Math.max(-0.85, Math.min(0.85, (e.gy || 0) + (T.gy || 0)));
      }
      let lid = e.lid, bot = e.bot, kind = e.kind === 'oval' ? 'oval' : e.kind;
      if (kind === 'line') { lid = 0.5; bot = 0.5; }
      if (kind === 'arc') { lid = 0.42; bot = 0.58; }
      const texKind = ['heart', 'x', 'spiral'].includes(kind) ? kind : 'oval';
      const pupil = Math.min(0.8, 0.36 * e.pr); // smaller resting pupil: big dark pupils read dazed
      lookEye(E.ball.material, this.iris, Math.round(pupil * 20) / 20, texKind === 'oval' && !EYE_STYLE ? null : eyeTex(this.iris, Math.round(pupil * 20) / 20, texKind));
      // gaze: roll the eyeball inside its oval (the oval is a non-uniformly scaled sphere, so the iris
      // foreshortens toward the rim, as if on a sphere)
      E.ball.rotation.set((e.gy - GAZE_UP) * 0.62, e.gx * 0.75, 0); // +x tips the front of the ball down: gy > 0 looks down (it was inverted)
      E.shape.scale.set(E.W * e.sx, E.H * e.sy, E.D);
      E.lidT.rotation.set(-Math.PI / 2 + Math.min(1, lid) * Math.PI, 0, THREE.MathUtils.degToRad(-e.tilt * sx));
      E.lidB.rotation.set(Math.PI / 2 - Math.min(1, bot) * Math.PI, 0, 0);
      // the catchlights hide as soon as a lid covers them (operator, 2026-11-04: in the stretch they stayed over the
      // closed eye): the upper lid's edge sits at cos(lid·π) of the half height, the lower one's at −cos(bot·π); the big
      // one is at +0.34, the small one at −0.2
      {
        const yt = Math.cos(Math.min(1, lid) * Math.PI), yb = -Math.cos(Math.min(1, bot) * Math.PI);
        E.glint.visible = kind === "oval" && yt > 0.42 && yb < 0.26;
        E.glint.children[0].visible = yt > -0.12 && yb < -0.28;
      }
      const shut = kind === "line" || kind === "arc";
      E.shape.visible = !shut; E.closed.visible = shut; E.closed.scale.set(1, kind === "line" ? -0.45 : 1, 1); if (shut) E.closed.position.y = kind === "line" ? -E.H * (0.08 + 0.1 * Math.max(0, Math.min(1, e.gy || 0))) : -E.H * 0.35; // a blink closes across the eye (a little lower as it looks down), not at its foot: on wide or flat bodies the low stroke read as the eyes vanishing (T19)
      gxs += e.gx || 0; gys += e.gy || 0;
    }
    // head: turn toward the gaze — this is what makes it read as a 3D creature, not a drawing
    const gx = gxs / 2, gy = gys / 2;
    const tilt = (ex.tilt || 0) + (st.tilt || 0) + (T ? T.head || 0 : 0), dy = (ex.dy || 0) + (st.dy || 0);
    this.pivot.rotation.set(gy * 0.22 + 0.04, gx * 0.42, THREE.MathUtils.degToRad(-tilt));
    const yaw = st.turn || 0; this.root.rotation.y = yaw; // everything turns together: creature, props, effects
    const sq = 1 + (st.breathe || 0) - (st.squash || 0), sqx = 1 - (st.breathe || 0) * 0.6 + (st.squash || 0);
    this.sq.scale.set(sqx, sq, sqx); this.sq.position.y = this.minY * (1 - sq); // grounded: the feet stay on the floor
    this.root.position.set((st.dx || 0) * 0.012, -dy * 0.012, 0); // dx: a shake (acts)
    // props stay put while the body hops or shakes (the counter-move, in the turned root's own space); the desk does
    // not turn either
    this.fixed.position.set(-this.root.position.x, -this.root.position.y, 0).applyAxisAngle(_Y, -yaw); this.ground.position.copy(this.fixed.position);
    this.ground.rotation.y = -yaw;
    this.setDeep(Math.abs(yaw) > 0.6);
    // mouth (st.mouth: an act opens it, 0..1)
    const open = st.voice ? lvl : st.mouth != null ? st.mouth : st.squash != null ? lvl : 0;
    const happy = ['happy', 'joy', 'proud', 'love', 'wink'].includes(exName), sad = ['sad', 'error', 'annoyed'].includes(exName);
    const o = exName === 'surprised' && !st.voice ? Math.max(0.5, open) : open;
    this.mouthOpen.visible = o > 0.05;
    this.mouthLine.visible = !this.mouthOpen.visible;
    this.mouthGrin.visible = !!st.grin; if (st.grin) this.mouthOpen.visible = this.mouthLine.visible = false;
    if (this.mouthOpen.visible) this.mouthOpen.scale.set(0.075 + o * 0.04, 0.035 + o * 0.09, 0.03);
    this.mouthLine.scale.set(1, sad ? -0.8 : happy ? 1.3 : 1, 1);
    this.mouthLine.position.y = sad ? -0.03 : 0;
  }
}

// ---------- stage: one renderer, many creatures blitted into 2D canvases ----------
// The key light: high enough for cast shadows (ears, hats on the body) and frontal enough that the face stays lit; the shade runs low on
// the body, not across the eyes and the mouth (operator, round 5). extent.ts takes shadows along it.
const KEY_LIGHT = [-2.5, 4.4, 4.6];
/** The side of its shadow map (px), over the 5 units round the creature: what the drawing's filter (drawn.js) cuts a clean edge from. */
const SHADOW_PX = 1024;
export class Stage {
  /** `fixed`: the host sizes the renderer (setRenderSize) to the canvas it shows, so a frame is rendered at the pixels it is
   *  shown in, and drawn into another canvas of that shape (a trial render's smaller one) it is only resampled. `leastLine`: the least a
   *  full line is drawn at, in pixels of the render, where the picture is so small that its own weight (drawn.js) would be a hair. */
  constructor(px = 256, mode = '', { fixed = false, leastLine = 1 } = {}) {
    this.fixed = fixed; this.leastLine = leastLine;
    const aspect = mode === 'wide' ? 3 / 2 : 1; this.w = Math.round(px * aspect); this.h = px; // wide: the app's stage tile (3:2)
    // Not preserved: a frame is copied into its canvas in the task that renders it, and a kept buffer makes the browser copy
    // (and a tile-based GPU store) every frame for nothing; the renderer's own canvas is never shown.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: false }); // (stencil: overEars)
    this.renderer.setPixelRatio(1); this.renderer.setSize(this.w, this.h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; // (a depth map read by comparison: drawn.js SHADOW)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 60);
    this.camera.position.set(0, 0.6, 6.7); this.camera.lookAt(0, 0.3, 0);
    const key = this.key = new THREE.DirectionalLight(0xffffff), sh = key.shadow; key.position.set(...KEY_LIGHT); key.castShadow = true;
    sh.mapSize.set(SHADOW_PX, SHADOW_PX); sh.camera.left = sh.camera.bottom = -2.5; sh.camera.right = sh.camera.top = 2.5;
    // (its depth over the creature's few units: over the light's default 500 the bias was a third of a unit, a hole in the shadow under the foot)
    sh.camera.near = 1; sh.camera.far = 14; sh.bias = -0.0008; sh.normalBias = 0.03;
    this.scene.add(key); key.layers.enable(OVER); sh.camera.layers.enable(OVER);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), floorMat());
    this.floor.rotation.x = -Math.PI / 2; this.floor.renderOrder = -1; this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.items = [];
  }
  /** The renderer takes this size (a frame is drawn at as many pixels as the canvas it is shown in holds). */
  setRenderSize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.renderer.setSize(w, h, false);
  }
  add(spec, canvas, opts = {}) {
    const c = new Creature3D(spec);
    c.root.visible = false;
    this.scene.add(c.root);
    const item = { c, canvas, spec, opts, off: opts.off ?? Math.random() * 10 };
    this.items.push(item);
    return item;
  }
  // product: the pose alone (the state's motion, the acts, a host's overrides), drawing nothing: a host measures what a creature
  // reaches by the same pose a frame shows (extent.ts), not a copy of it.
  pose(item, t, lvl, isStatic) {
    const { c, spec, opts } = item;
    let st = {};
    if (spec.state) { const [kt, kl] = KEY[spec.state] || [0, 0]; st = STATES3D[spec.state](isStatic ? kt : t + item.off, isStatic ? kl : lvl); }
    if (spec.state === 'speaking') st.voice = true; // the mouth follows the voice whatever mood plays over it
    if (opts.turn != null) st = Object.assign({}, st, { turn: opts.turn });
    const acted = c.actFrame(t, isStatic, (st = Object.assign({}, st)), isStatic ? (KEY[spec.state] || [0, 0.6])[1] : lvl); // acts: working styles, pastimes, moods
    const x = opts.extra || {};
    if (opts.extra) { const { expr, eyeStyle, ...rest } = x; st = Object.assign({}, st, rest); } // live overrides (pointer gaze, reaction hops) from an interactive host
    c.eyeOverride = x.eyeStyle !== undefined ? x.eyeStyle : acted.eyeStyle;
    const exName = x.expr || acted.expr || spec.expr || st.expr || 'neutral';
    c.pose(st, exName, isStatic ? (KEY[spec.state] || [0, 0.6])[1] : lvl);
  }
  // product: where the camera stands for an item's options: draw places it so, and a host projects a
  // creature through the same camera (extent.ts).
  aim(camera, opts) {
    const zm = opts.zoom || 1; camera.position.set(0, opts.fit ? 0.4 : 0.6, (opts.fit ? 5.0 : 6.7) * zm); camera.lookAt(0, opts.lookY != null ? opts.lookY : (opts.fit ? 0.02 : 0.3) - (zm - 1) * 0.55, 0); // zoom > 1: room around it (creator acts); lookY: an exact look height (a host's framing)
  }
  draw(item, t, lvl, isStatic) {
    const { c, spec, canvas, opts } = item;
    // the camera's aspect and the renderer's size follow the canvas: a creature is never stretched, whatever it is drawn into
    if (!this.fixed) { const ar = canvas.width / canvas.height; if (Math.abs(ar - this.camera.aspect) > Math.max(1e-3, 2 / Math.min(canvas.width, canvas.height))) { this.camera.aspect = ar; this.camera.updateProjectionMatrix(); this.w = Math.round(this.h * ar); this.renderer.setSize(this.w, this.h); } }
    this.pose(item, t, lvl, isStatic);
    for (const it of this.items) it.c.root.visible = it === item;
    this.floor.position.y = c.minY - 0.005;
    // the camera first, then what is worked out from where it stands: the light it sees, the line's weight, the lids
    this.aim(this.camera, opts); this.camera.updateMatrixWorld(); c.root.updateMatrixWorld(true);
    setView(this.camera, this.key, this.h, this.leastLine);
    for (const e of [c.eyes.L, c.eyes.R]) aimLid(e.lids, e.anchor, c.pivot, this.camera);
    this.renderer.render(this.scene, this.camera);
    // act effects that must always read in front (hearts, "!", cogs, juggling balls…): a second pass on layer 1 over
    // the cleared depth, lit by the same lights and shadow map (props that stand in front by depth stay in pass one)
    if (c.hasOver) {
      const R = this.renderer, au = R.autoClear, su = R.shadowMap.autoUpdate;
      R.autoClear = false; R.shadowMap.autoUpdate = false; R.clearDepth();
      this.camera.layers.set(OVER); R.render(this.scene, this.camera); this.camera.layers.set(0);
      R.autoClear = au; R.shadowMap.autoUpdate = su;
    }
    const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
  }
}

export { EXPR, KEY, STATES3D, TEMPER_NAMES, ACCESSORY_BUILDERS, EYE_STYLES, ACTS, mix, tint, shade };
