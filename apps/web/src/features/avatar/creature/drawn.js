// How a creature is drawn: a flat drawing, thin lined and crisp, on the rig's three.js scene (rig.js). The draughtsman's rules it keeps:
//  - flat colour and ONE shade (mat): the turn of the form and the shadows cast on it are one shape with one clean edge, anti-aliased in the
//    shader (multisampling only smooths a mesh's edges). The shadow map is read through a fixed smooth filter and cut at its half, so an edge
//    has no noise and no stairs, slivers close up, and corners come out rounded, as a brush leaves them;
//  - the iris is drawn by the shader too, so it is as sharp at any size as the line;
//  - a line of one weight, in the creature's own deep hue (outline): its thickness is in pixels of the picture, not in the size of each part,
//    with a floor for small pictures; pushed out from a closed, welded copy of the part (hullOf), so it has no gaps at seams or corners;
//  - ink strokes that taper (stroke), and a flat floor shadow under everything (floorMat).
import * as THREE from 'three';

// ---------- colours ----------
function hexToRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
export function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
export const shade = (c, t) => mix(c, '#1a1424', t);
export const tint = (c, t) => mix(c, '#ffffff', t);
/** A painter's shadow of a colour: darker and a little more saturated, its hue pushed toward red for warm colours and toward blue and violet
 *  for cool ones (a flat violet mix turns yellows a muddy brown). */
function shadowOf(hex) {
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
  const deg = hsl.h * 360, warm = deg < 75 || deg > 330;
  if (hsl.s < 0.12) return mix(shade(hex, 0.32), '#6a5a9a', 0.22);
  const h = (((warm ? deg - 14 : deg + 18) % 360) + 360) % 360;
  c.setHSL(h / 360, Math.min(1, hsl.s * 0.95 + 0.03), Math.max(0, hsl.l * 0.76 - 0.02), THREE.SRGBColorSpace);
  return '#' + c.getHexString(THREE.SRGBColorSpace);
}
/** The line of a creature of this colour: its own hue, gone deep. */
export const lineOf = (fill) => mix(shadowOf(shadowOf(fill)), '#2c2358', 0.38);

// ---------- what every material of the page's stages shares, written before each render (Stage.draw) ----------
/** The key light's direction in view space; a full-weight line in pixels of the picture, and the picture's height. */
const LIGHT = { value: new THREE.Vector3() }, LINE_PX = { value: 2 }, LINE_H = { value: 256 };
/** The full line's weight, a size in the creature's world. */
const LINE_WORLD = 0.0245;
/** Before a render `h` px tall: the light as this camera sees it, and the line's weight, never under `least` px. */
export function setView(camera, light, h, least) {
  LIGHT.value.copy(light.position).normalize().transformDirection(camera.matrixWorldInverse);
  LINE_H.value = h;
  LINE_PX.value = Math.max(least, (LINE_WORLD * h * camera.projectionMatrix.elements[5]) / (2 * camera.position.length()));
}

// Moves a vertex in depth only (view units, toward the eye), where it is drawn staying the same: what is drawn ON a surface (a mouth, a
// highlight) wins over it, and a part's line gives way at the part's root.
const PULL = (by) => `{ vec4 q = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${by}, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`;

// ---------- the light's one shape ----------
// The key light's shadow map through a tent of 7 × 7 texels (16 bilinear comparisons at fixed places): smooth, no noise. Most of a picture is
// nowhere near a shadow's edge: where five comparisons over the tent's reach agree, that is the answer.
const SHADOW = `
float litAt(vec4 c) {
  c.xyz /= c.w; c.z += directionalLightShadows[0].shadowBias;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  vec2 size = directionalLightShadows[0].shadowMapSize, uv = c.xy * size, b = floor(uv + 0.5), s = uv + 0.5 - b; vec4 near = vec4(2.0, 2.0, -2.0, 0.0) / size.xyxy;
  #define AT(d) textureLod(directionalShadowMap[0], vec3(c.xy + d, c.z), 0.0)
  float five = AT(near.ww) + AT(near.xy) + AT(near.zy) + AT(near.xz) + AT(near.zz);
  if (five < 0.001 || five > 4.999) return five * 0.2;
  b = (b - 0.5) / size;
  vec4 wx = vec4(5.0 * s.x - 6.0, 11.0 * s.x - 28.0, -(11.0 * s.x + 17.0), -(5.0 * s.x + 1.0));
  vec4 wy = vec4(5.0 * s.y - 6.0, 11.0 * s.y - 28.0, -(11.0 * s.y + 17.0), -(5.0 * s.y + 1.0));
  vec4 ox = (vec4(4.0 * s.x - 5.0, 4.0 * s.x - 16.0, -(7.0 * s.x + 5.0), -s.x) / wx + vec4(-3.0, -1.0, 1.0, 3.0)) / size.x;
  vec4 oy = (vec4(4.0 * s.y - 5.0, 4.0 * s.y - 16.0, -(7.0 * s.y + 5.0), -s.y) / wy + vec4(-3.0, -1.0, 1.0, 3.0)) / size.y;
  float sum = 0.0;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) sum += wx[i] * wy[j] * textureLod(directionalShadowMap[0], vec3(b + vec2(ox[i], oy[j]), c.z), 0.0);
  return sum / 2704.0;
}`;

const DRAWN_VS = `
#include <common>
#include <shadowmap_pars_vertex>
uniform float uPull;
varying vec3 vN; varying vec3 vWN; varying vec2 vUv;
#ifdef LID
uniform mat4 uToEye; varying vec3 vA;
#endif
void main() {
  vUv = uv;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  worldPosition.xyz += uPull * normalize(cameraPosition - worldPosition.xyz); // (in the light where it is drawn: its root is not in the head's own shade)
  #include <shadowmap_vertex>
  vN = normalize(transformedNormal);
  vWN = inverseTransformDirection(transformedNormal, viewMatrix);
  #ifdef LID
  vA = (uToEye * worldPosition).xyz;
  #endif
  if (uPull != 0.0) ${PULL('uPull')}
}`;
const DRAWN_FS = `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform vec3 uColor, uShade, uLight;
uniform float uUseMap, uEye, uPupil, uUnder;
uniform sampler2D uMap;
uniform vec3 uIrisRim, uIrisTop, uIris;
varying vec3 vN; varying vec3 vWN; varying vec2 vUv;
${SHADOW}
#ifdef LID
// A lid is skin: it takes the light of the face behind it, at the very point the eye sees through it, so the face's shade runs on across it
// unbroken. The face near the eye is a small grid of its normals and heights in the eye's own plane (lidGrid).
uniform sampler2D uGrid; uniform vec2 uSpan; uniform vec3 uCam; uniform mat4 uFromEye; uniform mat3 uFaceView, uFaceWorld;
uniform mat4 directionalShadowMatrix[1];
varying vec3 vA;
vec2 node(vec2 p) { return clamp(p / uSpan * 0.5 + 0.5, 0.0, 1.0) * float(GRID - 1) + 0.5; }
// (a smooth reading, a quadratic B-spline in four bilinear ones: between plain ones the edge of the shade would bend at each node)
vec4 face(vec2 p) {
  vec2 q = node(p), f = fract(q), c = f * (f - 1.0) + 0.5; vec4 t = vec4(q - c, q + c) / float(GRID);
  return 0.25 * (textureLod(uGrid, t.xy, 0.0) + textureLod(uGrid, t.xw, 0.0) + textureLod(uGrid, t.zy, 0.0) + textureLod(uGrid, t.zw, 0.0));
}
#endif
// 0 inside, 1 outside, over one pixel
float edge(float d) { return clamp(d / max(fwidth(d), 1e-6) + 0.5, 0.0, 1.0); }
// two shades joined as one shape: where they meet, the corner between them is filled round, as a brush would
float join(float a, float b) { float k = max(0.7 - abs(a - b), 0.0) / 0.7; return min(a, b) - k * k * 0.175; }
void main() {
  #ifdef LID
  vec3 ray = vA - uCam, at = vA;
  for (int i = 0; i < 3; i++) at = vA + ray * ((textureLod(uGrid, node(at.xy) / float(GRID), 0.0).w - vA.z) / ray.z);
  vec4 skin = face(at.xy); vec3 N = normalize(uFaceView * skin.xyz), WN = normalize(uFaceWorld * skin.xyz);
  vec4 sc = directionalShadowMatrix[0] * vec4((uFromEye * vec4(at.xy, skin.w, 1.0)).xyz + WN * 0.03, 1.0);
  #else
  vec3 N = normalize(vN), WN = normalize(vWN); if (!gl_FrontFacing) N = -N;
  vec4 sc = vDirectionalShadowCoord[0];
  #endif
  vec3 base = uColor, sh = uShade;
  if (uEye > 0.5) {
    // the iris, in its own radius from its centre on the eyeball (eyeTex's circles), the lid's shade on it a clean crescent
    vec2 p = vec2(vUv.x - 0.25, (vUv.y - 0.5) * 0.5) / 0.122;
    float r = length(p);
    vec3 m = mix(uIrisTop, uIris, 1.0 - edge(length(p - vec2(0.0, -0.13)) - 0.86));
    m = mix(m, vec3(0.00699, 0.00402, 0.00802), 1.0 - edge(r - uPupil));
    m = mix(m, uIrisRim, edge(r - 0.86));
    m = mix(m, vec3(0.9301, 0.8796, 0.8228), edge(r - 1.0));
    base *= m; sh *= m;
  } else if (uUseMap > 0.5) { vec3 m = texture2D(uMap, vUv).rgb; base *= m; sh *= m; }
  // where the light falls: the form turned to it, nothing in its way, and not the foot turned to the ground
  // (uUnder: how far an overhang's underside is taken as facing ahead, so the shade follows the side and does not run in under it)
  N.y += uUnder * 0.5 * (sqrt(N.y * N.y + 0.04) - N.y); N = normalize(N);
  float turned = (dot(N, uLight) * 0.5 - 0.005) / 0.09, foot = (WN.y + 0.8) * 5.0, seen = 1.0;
  if (min(turned, foot) > -0.8) seen = clamp(litAt(sc) * 2.0 - 1.0, -1.0, 1.0); // (past that it is in shade whatever is cast on it)
  float f = join(join(turned, seen), foot);
  gl_FragColor = vec4(mix(sh, base, smoothstep(-1.0, 1.0, f / clamp(fwidth(f), 0.035, 0.8))), 1.0);
  #include <colorspace_fragment>
}`;

/** The drawing's material: `color` and its one shade (`shadow`: one chosen by hand). `emissive`: it glows, so its shade is slight. `map`: a
 *  picture over it. `pull`: drawn that much nearer than it is (view units), over the line of what it lies on. */
export function mat(color, { shadow, emissive, map = null, pull = 0 } = {}) {
  const dark = shadow || mix(mix(color, shadowOf(color), 0.55), '#5f5b96', 0.1);
  const m = new THREE.ShaderMaterial({
    vertexShader: DRAWN_VS, fragmentShader: DRAWN_FS, lights: true, shadowSide: THREE.DoubleSide, // (an open hat casts its whole shape)
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uColor: { value: new THREE.Color(color) }, uShade: { value: new THREE.Color(emissive ? mix(color, dark, 0.3) : dark) },
      uMap: { value: map }, uUseMap: { value: map ? 1 : 0 }, uPull: { value: pull }, uUnder: { value: 0 },
      uEye: { value: 0 }, uPupil: { value: 0.36 }, uIris: { value: new THREE.Color() }, uIrisRim: { value: new THREE.Color() }, uIrisTop: { value: new THREE.Color() },
    },
  });
  m.uniforms.uLight = LIGHT;
  return m;
}
/** The eyeball: the iris drawn by the shader (`pupil`: its radius over the iris's), or with `map`, a painted eye. */
export function lookEye(m, iris, pupil, map) {
  const u = m.uniforms;
  u.uEye.value = map ? 0 : 1; u.uMap.value = map; u.uUseMap.value = map ? 1 : 0; u.uPupil.value = pupil;
  if (!map && m.userData.iris !== iris) { m.userData.iris = iris; u.uIris.value.set(iris); u.uIrisTop.value.set(shade(iris, 0.3)); u.uIrisRim.value.set(shade(iris, 0.55)); }
}

// ---------- lids ----------
const GRID = 33;
/** The face round an eye, for its lids (LID): the body's normals (the pivot's space) and heights over ±spanX, ±spanY of the eye, in the eye's
 *  plane; the body's triangles laid flat on the grid, the nearest kept. Past the face's edge: the nearest there is. */
function lidGrid(anchor, geo, spanX, spanY) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = P.count, q = new Float32Array(n * 3), d = new Float32Array(GRID * GRID * 4), top = new Float32Array(GRID * GRID).fill(-9), v = new THREE.Vector3();
  anchor.updateMatrix(); const M = new THREE.Matrix4().copy(anchor.matrix).invert(), S = (GRID - 1) / 2;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); q[i * 3] = (v.x / spanX + 1) * S; q[i * 3 + 1] = (v.y / spanY + 1) * S; q[i * 3 + 2] = v.z; }
  for (let t = 0, m = I ? I.count : n; t < m; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2;
    const ax = q[a * 3], ay = q[a * 3 + 1], bx = q[b * 3], by = q[b * 3 + 1], cx = q[c * 3], cy = q[c * 3 + 1], area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area < 1e-9) continue; // (its back, or on edge)
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(GRID - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(GRID - 1, Math.floor(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const wb = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, wc = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area, wa = 1 - wb - wc;
      if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
      const z = wa * q[a * 3 + 2] + wb * q[b * 3 + 2] + wc * q[c * 3 + 2], k = y * GRID + x; if (z <= top[k] || z > 1) continue;
      top[k] = z; v.set(wa * N.getX(a) + wb * N.getX(b) + wc * N.getX(c), wa * N.getY(a) + wb * N.getY(b) + wc * N.getY(c), wa * N.getZ(a) + wb * N.getZ(b) + wc * N.getZ(c)).normalize();
      d.set([v.x, v.y, v.z, z], k * 4);
    }
  }
  // spread over what the face does not reach, a ring at a time
  for (let left = true, r = 0; left && r < GRID * 2; r++) {
    left = false; const now = top.slice();
    for (let k = 0; k < now.length; k++) if (now[k] === -9) { const x = k % GRID, y = (k - x) / GRID; let from = -1; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < GRID && Y < GRID && now[Y * GRID + X] !== -9) from = Y * GRID + X; } if (from < 0) left = true; else { top[k] = now[from]; d.copyWithin(k * 4, from * 4, from * 4 + 4); } }
  }
  // (half floats: WebGL reads them smoothly everywhere, whole ones only by an extension)
  const t = new THREE.DataTexture(Uint16Array.from(d, THREE.DataUtils.toHalfFloat), GRID, GRID, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** The skin's material for one eye's lids. */
export function lidMat(skin, anchor, body, spanX, spanY) {
  const grid = lidGrid(anchor, body.geometry, spanX, spanY);
  const m = skin.clone(); m.side = THREE.DoubleSide; m.defines = { LID: 1, GRID };
  Object.assign(m.uniforms, { uLight: LIGHT, uGrid: { value: grid }, uSpan: { value: new THREE.Vector2(spanX, spanY) }, uCam: { value: new THREE.Vector3() }, uToEye: { value: new THREE.Matrix4() }, uFromEye: { value: new THREE.Matrix4() }, uFaceView: { value: new THREE.Matrix3() }, uFaceWorld: { value: new THREE.Matrix3() } });
  m.addEventListener('dispose', () => grid.dispose());
  return m;
}
const _m = new THREE.Matrix4();
/** Where this frame's camera and head put it (Stage.draw, the creature's matrices made). */
export function aimLid(m, anchor, pivot, camera) {
  const u = m.uniforms;
  u.uFromEye.value.copy(anchor.matrixWorld); u.uToEye.value.copy(anchor.matrixWorld).invert();
  u.uCam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(u.uToEye.value);
  u.uFaceWorld.value.getNormalMatrix(pivot.matrixWorld); u.uFaceView.value.getNormalMatrix(_m.multiplyMatrices(camera.matrixWorldInverse, pivot.matrixWorld));
}

/** The floor: the creature's shadow as one flat shape, drawn before the creature so it never lies over its line. */
export function floorMat() {
  return new THREE.ShaderMaterial({
    lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uColor: { value: new THREE.Color('#3b2f63') }, uOpacity: { value: 0.3 } },
    vertexShader: `
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * worldPosition; // on the floor itself: its shadow meets the foot
}`,
    fragmentShader: `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform vec3 uColor; uniform float uOpacity;
${SHADOW}
void main() {
  float s = 0.5 - litAt(vDirectionalShadowCoord[0]), a = uOpacity * smoothstep(-1.0, 1.0, s / clamp(fwidth(s) * 1.5, 0.16, 0.5));
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,
    // (blended, yet drawn with the solids: three draws what is \`transparent\` after them)
    transparent: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

// ---------- the line ----------
const hulls = new WeakMap(), KEY = 131072;
/** A part's copy for its line: every vertex welded (a seam or a hard corner is one point), holes closed, and each vertex's way out scaled so
 *  the line keeps its weight round a corner. The part's own normals are made one across its seams (a lathe's, a sphere's). */
function hullOf(geo) {
  let hull = hulls.get(geo); if (hull) return hull;
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, at = new Map(), of = new Int32Array(P.count), pos = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = (Math.round(x * 5000) + 65536) + (Math.round(y * 5000) + 65536) * KEY + (Math.round(z * 5000) + 65536) * KEY * KEY;
    let j = at.get(k); if (j === undefined) { j = pos.length / 3; at.set(k, j); pos.push(x, y, z); }
    of[i] = j;
  }
  const idx = [], n = I ? I.count : P.count;
  for (let i = 0; i + 2 < n; i += 3) { const a = of[I ? I.getX(i) : i], b = of[I ? I.getX(i + 1) : i + 1], c = of[I ? I.getX(i + 2) : i + 2]; if (a !== b && b !== c && c !== a) idx.push(a, b, c); }
  // open? (each inner edge is walked once each way, so a closed surface's sum is nothing)
  const h = (v) => { const s = Math.sin(v * 12.9898 + 1) * 43758.5453; return s - Math.floor(s); }, g = (v) => h(v + 0.5);
  let sum = 0; for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = idx[i + e], b = idx[i + (e + 1) % 3]; sum += h(a) * g(b) - h(b) * g(a); }
  if (Math.abs(sum) > 1e-6 && !geo.userData.open) close(pos, idx);
  // the way out of each vertex: its faces' directions, by the angle each takes there
  const count = pos.length / 3, out = new Float32Array(count * 3), fn = new Float32Array(idx.length), least = new Float32Array(count).fill(1);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]]; A.fromArray(pos, t[0] * 3); B.fromArray(pos, t[1] * 3); C.fromArray(pos, t[2] * 3);
    f.crossVectors(u.subVectors(B, A), v.subVectors(C, A)); if (f.lengthSq() < 1e-18) continue; f.normalize(); f.toArray(fn, i);
    const V = [A, B, C];
    for (let e = 0; e < 3; e++) { u.subVectors(V[(e + 1) % 3], V[e]).normalize(); v.subVectors(V[(e + 2) % 3], V[e]).normalize(); const w = Math.acos(Math.max(-1, Math.min(1, u.dot(v)))), o = t[e] * 3; out[o] += f.x * w; out[o + 1] += f.y * w; out[o + 2] += f.z * w; }
  }
  for (let j = 0; j < count; j++) { const o = j * 3, l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1; out[o] /= l; out[o + 1] /= l; out[o + 2] /= l; }
  if (N) for (let i = 0; i < P.count; i++) { const o = of[i] * 3; if (N.getX(i) * out[o] + N.getY(i) * out[o + 1] + N.getZ(i) * out[o + 2] > 0.985) N.setXYZ(i, out[o], out[o + 1], out[o + 2]); }
  for (let i = 0; i < idx.length; i++) { const k = i - i % 3, o = idx[i] * 3; if (fn[k] || fn[k + 1] || fn[k + 2]) least[idx[i]] = Math.min(least[idx[i]], fn[k] * out[o] + fn[k + 1] * out[o + 1] + fn[k + 2] * out[o + 2]); }
  for (let j = 0; j < count; j++) { const m = 1 / Math.max(0.6, least[j]); out[j * 3] *= m; out[j * 3 + 1] *= m; out[j * 3 + 2] *= m; }
  hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('normal', new THREE.BufferAttribute(out, 3)); hull.setIndex(idx);
  hulls.set(geo, hull); return hull;
}
// Closes each hole of an open surface (a cap's mouth) with a fan, so its rim has a line too; a flat piece (a disc) is left as it is.
function close(pos, idx) {
  const E = new Map(), N = pos.length / 3;
  for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = idx[i + e], b = idx[i + (e + 1) % 3], back = b * N + a; if (E.has(back)) E.delete(back); else E.set(a * N + b, [a, b]); }
  const next = new Map(); for (const [a, b] of E.values()) next.set(b, a); // (walked backwards: the fan faces out)
  const flat = (() => { const n = new THREE.Vector3(), m = new THREE.Vector3(), p = (i) => new THREE.Vector3().fromArray(pos, idx[i] * 3); for (let i = 0; i < idx.length; i += 3) { const a = p(i); m.crossVectors(p(i + 1).sub(a), p(i + 2).sub(a)); if (m.lengthSq() < 1e-18) continue; m.normalize(); if (!n.lengthSq()) n.copy(m); else if (n.dot(m) < 0.995) return false; } return true; })();
  if (flat) return;
  while (next.size) {
    const first = next.keys().next().value, loop = []; let v = first;
    while (next.has(v)) { loop.push(v); const w = next.get(v); next.delete(v); v = w; }
    if (v !== first || loop.length < 3) continue;
    const c = [0, 0, 0]; for (const j of loop) for (let k = 0; k < 3; k++) c[k] += pos[j * 3 + k] / loop.length;
    const m = pos.length / 3; pos.push(...c); loop.forEach((j, i) => idx.push(j, loop[(i + 1) % loop.length], m));
  }
}
/** The line's material: `thick` as the rig asks for it (the body's 0.032, a hat's 0.026, a button's 0.016), read as a weight: the silhouette
 *  is the full line and small parts take a finer one. `near`: how much nearer than it is the line is drawn (view units). Behind by default:
 *  where a part grows out of another (an ear, a horn) no line crosses its root. In front (a band, a cuff, a knot: `sits`), it runs whole where
 *  the part lies on another. */
function lineMat(color, thick, near = -0.05) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }), w = Math.min(1, Math.sqrt(thick / 0.032));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLinePx: LINE_PX, uLineH: LINE_H, uLineW: { value: w }, uPull: { value: near } });
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float uLinePx, uLineH, uLineW, uPull;\nvoid main() {').replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
      vec3 out3 = normalMatrix * normal; out3 *= length(normal) / max(length(out3), 1e-6);
      mvPosition.xyz += out3 * (uLinePx * uLineW * 2.0 * -mvPosition.z / (projectionMatrix[1][1] * uLineH));
      gl_Position = projectionMatrix * mvPosition;
      ${PULL('uPull')}`);
  };
  m.customProgramCacheKey = () => 'drawn-line';
  return m;
}
/** Gives a mesh its line and returns it, unless `thick` is 0. Its geometry says how the line stands (`sits`: lineMat's near; `open`: hullOf). */
export function outline(mesh, color, thick = 0.028) {
  if (!(thick > 0)) return null;
  const o = new THREE.Mesh(hullOf(mesh.geometry), lineMat(color, thick, mesh.geometry.userData.sits));
  o.userData.outline = true; mesh.add(o); return o;
}
/** A flat colour that lies on a surface: drawn `by` view units nearer. */
export function flat(color, by = 0.06) {
  const m = new THREE.MeshBasicMaterial({ color });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPull = { value: by };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float uPull;\nvoid main() {').replace('#include <project_vertex>', `#include <project_vertex>\n${PULL('uPull')}`);
  };
  m.customProgramCacheKey = () => 'drawn-flat';
  return m;
}
/** An ink stroke along an arc of radius `r` (from angle 0 to `a`, as a torus's), `w` by `h` half thick, thinning to a point over `tip` of
 *  its length at each end. */
export function stroke(r, w, h, a, tip = 0.2, seg = 48) {
  const g = new THREE.TorusGeometry(r, 1, 12, seg, a), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (i % (seg + 1)) / seg, d = Math.min(1, Math.min(u, 1 - u) / tip), k = Math.max(0.02, Math.pow(d * (2 - d), 0.7)), an = u * a, c = Math.cos(an), s = Math.sin(an);
    const rad = p.getX(i) * c + p.getY(i) * s - r;
    p.setXYZ(i, (r + rad * w * k) * c, (r + rad * w * k) * s, p.getZ(i) * h * k);
  }
  return g;
}
