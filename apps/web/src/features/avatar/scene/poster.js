// The offline wanted poster: ported from the frozen design reference's creator (reference/2026-11-04/src/creator.js,
// SHA-256 ee99a60d…: posterScene, posterPaper, worn, scroll, drawPoster's art; T12–T14), its
// code, constants, curves and timings unchanged, line for line, so it diffs against the reference. What the creator read
// from its own globals comes in as arguments, each marked "product:": the creature's
// portrait (posterPortrait: creature/host.ts), the seed its paper and bounty are rolled from (the creature's choices,
// joined as the creator joins them: posterSeed) and the words (i18n, stage.poster.*). poster.d.ts declares what TypeScript
// reads of it; WantedPoster.tsx draws it where the creature stands, on the plain page.

// ---------- wanted poster (offline): a closer nod to the One Piece bounty poster, in the toon style ----------
// Aged, stained paper; WANTED in a heavy display serif; the creature's photo framed against a sea scene; the status in
// the name line's place; the bounty with the token sign in the bounty's heavy number style; the fine print and the
// issuer in the footer, as the marine's posters set them. The words are the product's (i18n/locales/en.ts).
// product: the poster's words are translated and Canvas takes no CSS variable, so the faces the page names for scripts the
// Latin ones lack (ui/styles/tokens.css --sv-font-cjk and --sv-font-indic: Han, Kana, Hangul, Devanagari) follow the Latin ones.
const SCRIPTS = '"PingFang SC", "Hiragino Sans", "Apple SD Gothic Neo", "Malgun Gothic", "Microsoft YaHei", "Yu Gothic", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "Noto Sans KR", "Kohinoor Devanagari", "Devanagari Sangam MN", "Nirmala UI", "Noto Sans Devanagari", "Mangal"';
const SERIF = `"Times New Roman", "Bodoni 72", "DejaVu Serif", Georgia, ${SCRIPTS}, serif`, SERIF_C = `"Times New Roman", "DejaVu Serif Condensed", "DejaVu Serif", Georgia, ${SCRIPTS}, serif`;
export function seedNum(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function fitText(g, text, x, y, width, font, align = 'center', heavy = 0) {
  g.font = font; const w = g.measureText(text).width; g.save(); g.translate(x, y); g.scale(Math.min(1, width / w), 1); g.textAlign = align;
  if (heavy) { g.lineWidth = heavy; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; g.strokeText(text, 0, 0); } // a heavier weight than the font has
  g.fillText(text, 0, 0); g.restore();
}
export const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// product: the seed a creature's paper and bounty are rolled from, as the creator joins its choices (drawPoster's seed)
export const posterSeed = (c) => [c.body, c.color, c.accent, c.iris, c.ears, c.head, c.face].join('|');
// product: the bounty as the creator rolls it (drawPoster), in the interface's language
export const posterBounty = (seed, language) => new Intl.NumberFormat(language).format((100 + (seedNum(seed) % 900)) * 1e6) + '-';
// the photo's backdrop: sky and sea, a far island, a sandy foreground for it to stand on (flat toon shapes)
function posterScene(g, w, h, r) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, '#8ccbef'); sky.addColorStop(1, '#dff2fb'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffffffd0'; [[0.2, 0.2, 0.22], [0.78, 0.13, 0.18], [0.55, 0.32, 0.12]].forEach(([x, y, s]) => { const cx = x * w, cy = y * h, rr = s * w; g.beginPath(); [[-0.5, 0.1, 0.42], [-0.1, -0.12, 0.55], [0.35, 0, 0.42], [0.65, 0.12, 0.28]].forEach(([dx, dy, k]) => { g.moveTo(cx + dx * rr + k * rr, cy + dy * rr); g.arc(cx + dx * rr, cy + dy * rr, k * rr, 0, 7); }); g.rect(cx - 0.8 * rr, cy + 0.05 * rr, 1.6 * rr, 0.25 * rr); g.fill(); });
  g.fillStyle = '#7fb38c'; g.beginPath(); g.ellipse(w * 0.14, h * 0.62, w * 0.16, h * 0.07, 0, Math.PI, 0); g.fill(); // a far island
  const sea = g.createLinearGradient(0, h * 0.62, 0, h); sea.addColorStop(0, '#5aa8d6'); sea.addColorStop(1, '#3a86bb'); g.fillStyle = sea; g.fillRect(0, h * 0.62, w, h * 0.38);
  g.strokeStyle = '#ffffffa0'; g.lineWidth = Math.max(2, w / 160); g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const y = h * (0.66 + r() * 0.2), x = r() * w, l = w * (0.05 + r() * 0.07); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - h * 0.012, x + l, y); g.stroke(); }
  g.fillStyle = '#f2dcae'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.8, w, h * 0.87); g.lineTo(w, h); g.fill();
}
// paper: an uneven torn edge, gradient, fibres and speckles, stains with darker rims, two folds, burnt edges
function posterPaper(g, x0, y0, w, h, r) {
  const edge = [], step = 12;
  for (let x = 0; x <= w; x += step) edge.push([x0 + x, y0 + (r() - 0.5) * 5]);
  for (let y = step; y <= h; y += step) edge.push([x0 + w + (r() - 0.5) * 5, y0 + y]);
  for (let x = w - step; x >= 0; x -= step) edge.push([x0 + x, y0 + h + (r() - 0.5) * 5]);
  for (let y = h - step; y > 0; y -= step) edge.push([x0 + (r() - 0.5) * 5, y0 + y]);
  const path = () => { g.beginPath(); edge.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  g.save(); path(); g.fillStyle = 'rgba(40,25,10,.28)'; g.translate(12, 16); g.fill(); g.restore(); // drop shadow
  path(); const pg = g.createLinearGradient(x0, y0, x0 + w * 0.3, y0 + h); pg.addColorStop(0, '#efdcae'); pg.addColorStop(1, '#e3c995'); g.fillStyle = pg; g.fill();
  g.save(); path(); g.clip();
  for (let i = 0; i < 1100; i++) { g.strokeStyle = `rgba(110,75,35,${0.04 + r() * 0.08})`; g.lineWidth = 0.8 + r(); const x = x0 + r() * w, y = y0 + r() * h, a = (r() - 0.5) * 0.8, l = 3 + r() * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(95,60,25,${0.04 + r() * 0.16})`; g.beginPath(); g.arc(x0 + r() * w, y0 + r() * h, 0.4 + r() * 1.2, 0, 7); g.fill(); }
  for (let i = 0; i < 7; i++) { // stains: a soft blot with a darker rim, a couple of satellites
    const cx = x0 + r() * w, cy = y0 + r() * h, rr = 14 + r() * 48;
    for (let j = 0; j < 3; j++) { const sx = cx + (r() - 0.5) * rr, sy = cy + (r() - 0.5) * rr, s = rr * (j ? 0.25 + r() * 0.35 : 1); const sg = g.createRadialGradient(sx, sy, s * 0.2, sx, sy, s); sg.addColorStop(0, 'rgba(160,110,50,.05)'); sg.addColorStop(0.85, 'rgba(150,100,40,.13)'); sg.addColorStop(1, 'rgba(120,80,30,0)'); g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, s, 0, 7); g.fill(); }
  }
  for (const [ax, ay, bx, by] of [[x0, y0 + h * 0.46, x0 + w, y0 + h * 0.47], [x0 + w * 0.5, y0, x0 + w * 0.49, y0 + h]]) { // folds
    g.strokeStyle = 'rgba(255,248,230,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    g.strokeStyle = 'rgba(120,80,40,.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ax + 1.5, ay + 1.5); g.lineTo(bx + 1.5, by + 1.5); g.stroke();
  }
  for (const [gx0, gy0, gx1, gy1, fx, fy, fw, fh] of [[x0, 0, x0 + 46, 0, x0, y0, 46, h], [x0 + w, 0, x0 + w - 46, 0, x0 + w - 46, y0, 46, h], [0, y0, 0, y0 + 46, x0, y0, w, 46], [0, y0 + h, 0, y0 + h - 46, x0, y0 + h - 46, w, 46]]) {
    const bg = g.createLinearGradient(gx0, gy0, gx1, gy1); bg.addColorStop(0, 'rgba(120,70,20,.38)'); bg.addColorStop(1, 'rgba(120,70,20,0)'); g.fillStyle = bg; g.fillRect(fx, fy, fw, fh);
  }
  g.restore();
  path(); g.strokeStyle = 'rgba(70,45,20,.55)'; g.lineWidth = 2; g.stroke();
}
// worn print: ink with flecks of paper showing through
function worn(g, draw, r, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const t = c.getContext('2d'); draw(t);
  t.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (w * h) / 260; i++) { t.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.5})`; t.beginPath(); t.arc(r() * w, r() * h, 0.5 + r() * 1.6, 0, 7); t.fill(); }
  g.drawImage(c, 0, 0);
}
function scroll(g, x, y, s, flip) { // the product's side flourish
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
  g.moveTo(7, 1); g.quadraticCurveTo(1, 2, 2.5, 7); g.quadraticCurveTo(4, 11, 1, 13); g.quadraticCurveTo(5, 16, 2.5, 20); g.quadraticCurveTo(0.5, 25, 4, 27.5); g.quadraticCurveTo(7.5, 30, 5, 34); g.quadraticCurveTo(3.5, 36.5, 7, 37); g.stroke();
  g.beginPath(); g.arc(7, 1.3, 1.2, 0, 7); g.arc(7, 36.7, 1.2, 0, 7); g.fill(); g.restore();
}
export const INK = '#2b1f16', PW = 610, PH = 880, MARGIN = 40;
// product: the art, on its own canvas (drawPoster's middle). pic: the portrait ({ img, box }: posterPortrait), or null
// where no creature can be drawn (the photo keeps its sea scene); seed: posterSeed; words: { title, status, fine[3] };
// bounty: posterBounty.
export function posterArt(pic, pk, seed, words, bounty) {
  const r = rngOf(seedNum(seed));
  const ink = INK, pw = PW, ph = PH, x0 = -pw / 2, y0 = -ph / 2, M = MARGIN;
  const POSTER = words; // product: the words, from i18n
  // the art, on its own canvas (a margin for its drop shadow)
  const art = document.createElement('canvas'); art.width = Math.ceil((pw + 2 * M) * pk); art.height = Math.ceil((ph + 2 * M) * pk);
  const g = art.getContext('2d'); g.translate((M + pw / 2) * pk, (M + ph / 2) * pk); g.scale(pk, pk);
  posterPaper(g, x0, y0, pw, ph, r);
  // the photo: sea scene, the creature fitted inside with its hat (bottom on the sand), an aged tint, a thin frame
  const fx = x0 + 48, fy = y0 + 182, fw = pw - 96, fh = 388, s2 = 2;
  const ph2 = document.createElement('canvas'); ph2.width = fw * s2; ph2.height = fh * s2; const p = ph2.getContext('2d');
  posterScene(p, ph2.width, ph2.height, r);
  if (pic) { const [bx, by, bw, bh] = pic.box, k = Math.min((ph2.width * 0.8) / bw, (ph2.height * 0.86) / bh), dw = bw * k, dh = bh * k;
    p.drawImage(pic.img, bx, by, bw, bh, (ph2.width - dw) / 2, ph2.height * 0.95 - dh, dw, dh); }
  p.globalCompositeOperation = 'multiply'; p.fillStyle = 'rgba(240,215,160,.32)'; p.fillRect(0, 0, ph2.width, ph2.height); p.globalCompositeOperation = 'source-over';
  g.drawImage(ph2, fx, fy, fw, fh);
  g.lineWidth = 4; g.strokeStyle = ink; g.strokeRect(fx, fy, fw, fh);
  // the words, worn into the paper
  g.save(); g.translate(x0, y0);
  worn(g, (t) => {
    t.fillStyle = ink; t.strokeStyle = ink;
    t.letterSpacing = '5px'; fitText(t, POSTER.title, pw / 2, 158, pw - 64, `bold 172px ${SERIF}`, 'center', 7); t.letterSpacing = '0px';
    // name line, between the side flourishes and two rules
    const ny = fy - y0 + fh + 84;
    t.lineWidth = 2; t.beginPath(); t.moveTo(70, ny - 64); t.lineTo(pw - 70, ny - 64); t.stroke();
    scroll(t, 30, ny - 58, 2.1, false); scroll(t, pw - 30, ny - 58, 2.1, true);
    fitText(t, POSTER.status, pw / 2, ny, pw - 150, `bold 68px ${SERIF}`, 'center', 3);
    // bounty: the token sign (a T crossed twice), then whole millions with the trailing dash
    const byy = ny + 92; // product: the bounty comes in (posterBounty)
    t.save(); t.translate(86, byy - 62); t.scale(4.6, 4.6); t.lineWidth = 2.1; t.lineCap = 'butt'; t.beginPath(); t.moveTo(0.6, 2); t.lineTo(9.4, 2); t.moveTo(5, 2); t.lineTo(5, 12.6); t.quadraticCurveTo(5, 14, 3, 14); t.moveTo(0.8, 5.8); t.lineTo(9.2, 5.8); t.moveTo(1.4, 9.2); t.lineTo(8.6, 9.2); t.stroke(); t.restore();
    t.letterSpacing = '2px'; fitText(t, bounty, 146, byy, pw - 190, `bold 84px ${SERIF_C}`, 'left', 3); t.letterSpacing = '0px';
    t.lineWidth = 2; t.beginPath(); t.moveTo(70, byy + 22); t.lineTo(pw - 70, byy + 22); t.stroke();
    // footer: the fine print at the left, the issuer at the right
    POSTER.fine.forEach((line, i) => fitText(t, line, 40, ph - 76 + i * 17, 300, `bold 13px "DejaVu Sans", Arial, ${SCRIPTS}, sans-serif`, 'left'));
    // The issuer is the product's name, which is not translated.
    t.letterSpacing = '2px'; fitText(t, 'SIDEVOICE', pw - 40, ph - 42, 200, `bold 44px ${SERIF}`, 'right', 2); t.letterSpacing = '0px';
  }, r, pw, ph);
  g.restore();
  return art;
}
