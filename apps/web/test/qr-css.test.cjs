const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The QR code's tile (ui/primitives/QrCode.tsx) is what a camera reads: white, its symbol dark on it in one colour, the
 * violet's deep step (the premium redesign, 2026-12-22; before it the brand's berenjena, T54), fixed in every theme, palette and contrast mode; its corners the nested
 * radii QrCode sets, else never past the quiet zone; it shrinks with a narrow container; the mark (the brand's tile) drawn
 * as it is. jsdom reads no stylesheet, so these are held here. The catalogue's QR editor (QrCodeLab) colours its own paths,
 * never through this sheet. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("ui/styles/components.css");
const rule = (selector) => {
  const found = [...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, head]) => head.trim() === selector);
  assert.ok(found, selector);
  return found[2];
};
/** The brand's palette (brand-resources, color/palette.json): the colours a module may be, and the two too light for one. */
const BRAND = { berenjena: "#4a2f6b", violet: "#4c319c", noche: "#2a1a40", lila: "#c9b6ec", mostaza: "#e0a82e" };
/** The tile's custom properties, each resolved down to a colour. */
function colours() {
  const vars = Object.fromEntries([...rule(".ui-qr-tile").matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
  const resolve = (value, depth = 0) => (depth > 8 ? value : value.replace(/var\((--[\w-]+)\)/g, (_, name) => resolve(vars[name], depth + 1)));
  return Object.fromEntries(Object.keys(vars).map((name) => [name, resolve(vars[name])]));
}
const luminance = (hex) => {
  const channel = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const onWhite = (hex) => 1.05 / (luminance(hex) + 0.05);
test("the tile is white, its ink fixed, never a theme's or a palette's", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /background: #ffffff;/);
  // Every colour the symbol is drawn with is spelt here: no theme's token.
  for (const [name, value] of Object.entries(colours()))
    if (!["--ui-qr-size", "--ui-qr-zone"].includes(name)) assert.match(value, /^#[0-9a-f]{6}$/, `${name}: ${value}`);
  // One ink, the symbol's SVG's, its paths inheriting it; nothing restyles the tile or its parts anywhere else: no look,
  // theme, palette or other override.
  assert.deepEqual(Object.keys(colours()), ["--ui-qr-ink"]);
  assert.equal(rule(".ui-qr-tile > svg"), " display: block; width: 100%; height: 100%; fill: var(--ui-qr-ink); ");
  const elsewhere = [...ui.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, head]) => head.trim()).filter((head) => /\.ui-qr-(tile|mark|eyes|pupils|accent|modules|badge)\b/.test(head));
  assert.deepEqual(elsewhere, [".ui-qr-tile", ".ui-qr-tile > svg", ".ui-qr-mark", ".ui-qr-mark > *"]);
  for (const sheet of ["ui/styles/tokens.css", "ui/styles/base.css"]) assert.ok(!read(sheet).includes("ui-qr"), sheet);
});

test("the symbol is the violet's deep step, far past 4.5:1 on the white (a camera reads dark on light)", () => {
  const ink = colours()["--ui-qr-ink"];
  assert.equal(ink, BRAND.violet);
  assert.ok(onWhite(ink) >= 9, `${ink}: ${onWhite(ink).toFixed(2)}`);
});

test("the lila and the mostaza, too light for a module, are never one: only the mark wears them", () => {
  const c = colours();
  for (const light of [BRAND.lila, BRAND.mostaza]) {
    assert.ok(onWhite(light) < 4.5);
    assert.notEqual(c["--ui-qr-ink"], light);
  }
});

test("the mark fills its box as it is: no colour, filter or background of the tile's put on it", () => {
  assert.equal(rule(".ui-qr-mark"), " position: absolute; display: grid; aspect-ratio: 1; ");
  assert.equal(rule(".ui-qr-mark > *"), " width: 100%; height: 100%; ");
});

test("the mark is the brand kit's tile, the file unaltered", () => {
  const ours = fs.readFileSync(__dirname + "/../src/ui/icons/logos/sidevoice-tile.svg", "utf8");
  // Byte for byte brand-resources' logo/tile/sidevoice-tile.svg (its SHA-256 when it was copied, T48): a new tile there is
  // copied again, and this changes with it.
  assert.equal(require("node:crypto").createHash("sha256").update(ours).digest("hex"), "bd3ed2be2a564921c3e04a06b9cd08210a3f24a2b9338af748b0b72479b1e9ad");
  assert.match(ours, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#4a2f6b"\/>/);
  const fills = [...ours.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(([, fill]) => fill);
  assert.deepEqual(fills, [BRAND.berenjena, BRAND.lila, BRAND.lila, BRAND.lila, BRAND.mostaza, BRAND.lila]);
  // The product's QR wears it, its corners the look's (QR_FINAL.markCorner), and the pairing dialog draws that QR.
  assert.match(fs.readFileSync(__dirname + "/../src/ui/primitives/QrCode.tsx", "utf8"), /mark=\{<SidevoiceTile corner=\{QR_FINAL\.markCorner\} \/>\}/);
  assert.match(fs.readFileSync(__dirname + "/../src/features/pairing/PairDeviceDialog.tsx", "utf8"), /<QrCode value=\{shown\.code\} /);
});

test("a forced-colours mode and printing leave the tile as it is", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /forced-color-adjust: none;/);
  assert.match(tile, /print-color-adjust: exact;/);
});

test("the corners are the nested radii QrCode sets, else the card's at most and never wider than the quiet zone", () => {
  // QrCode sets --ui-qr-radius (each corner concentric with what sits in it, the quiet zone away: QrCode.test.tsx holds those
  // radii); the editor's other card leaves it unset, no rounder than the card or the quiet zone.
  assert.match(rule(".ui-qr-tile"), /border-radius: var\(--ui-qr-radius, min\(var\(--sv-radius-xl\), var\(--ui-qr-zone, 0px\)\)\);/);
  assert.ok(!/--ui-qr-radius:/.test(rule(".ui-qr-tile")), "the sheet never sets the nested radius itself");
});

test("the tile takes its size, and shrinks with a narrower container: one column no wider than it", () => {
  assert.match(rule(".ui-qr-tile"), /width: var\(--ui-qr-size, 192px\); max-width: 100%; aspect-ratio: 1;/);
  assert.match(rule(".ui-qr"), /grid-template-columns: minmax\(0, 1fr\);/);
});
