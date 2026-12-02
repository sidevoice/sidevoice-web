const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The QR code's tile (ui/primitives/QrCode.tsx) is what a camera reads: white, its modules and eyes dark on it in both
 * looks, in the brand's own colours, fixed in every theme, palette and contrast mode; its radius never past the quiet zone;
 * it shrinks with a narrow container; the mark (the brand's tile) drawn as it is. jsdom reads no stylesheet, so these are
 * held here. The eyes' pupils are their frames' colour (T49: the catalogue's editor sets either apart); its accent (the
 * logo pupil's odd bar) and one eye's own colour are spelt on their paths by QrCode, never by this sheet, and no look draws
 * either. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("ui/styles/components.css");
const rule = (selector) => {
  const found = [...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, head]) => head.trim() === selector);
  assert.ok(found, selector);
  return found[2];
};
/** The brand's palette (brand-resources, color/palette.json): the colours a module may be, and the two too light for one. */
const BRAND = { berenjena: "#4a2f6b", noche: "#2a1a40", lila: "#c9b6ec", mostaza: "#e0a82e" };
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
const DRAWN = ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye", "--ui-qr-pupil"];

test("the tile is white, its colours fixed, never a theme's or a palette's, and the same for both looks", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /background: #ffffff;/);
  // Every colour the symbol is drawn with is spelt here: no theme's token.
  for (const [name, value] of Object.entries(colours()))
    if (!["--ui-qr-size", "--ui-qr-zone"].includes(name)) assert.match(value, /^#[0-9a-f]{6}$/, `${name}: ${value}`);
  // Nothing restyles the tile or its parts anywhere else: no look, theme, palette or other override.
  const elsewhere = [...ui.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, head]) => head.trim()).filter((head) => /\.ui-qr-(tile|mark|eyes|pupils|accent|modules)\b/.test(head));
  assert.deepEqual(elsewhere, [".ui-qr-tile", ".ui-qr-tile > svg", ".ui-qr-eyes", ".ui-qr-pupils", ".ui-qr-mark", ".ui-qr-mark > *"]);
  assert.equal(rule(".ui-qr-eyes"), " fill: var(--ui-qr-eye); ");
  assert.equal(rule(".ui-qr-pupils"), " fill: var(--ui-qr-pupil); ");
  for (const sheet of ["ui/styles/tokens.css", "ui/styles/base.css"]) assert.ok(!read(sheet).includes("ui-qr"), sheet);
});

test("the modules and the eyes are the brand's own dark colours, noche to berenjena, far past 4.5:1 on the white", () => {
  const c = colours();
  assert.equal(c["--ui-qr-deep"], BRAND.noche);
  assert.equal(c["--ui-qr-edge"], BRAND.berenjena);
  assert.equal(c["--ui-qr-eye"], BRAND.berenjena);
  assert.match(rule(".ui-qr-tile"), /--ui-qr-pupil: var\(--ui-qr-eye\);/);
  assert.equal(c["--ui-qr-pupil"], BRAND.berenjena);
  for (const name of DRAWN) assert.ok(onWhite(c[name]) >= 4.5, `${name} ${c[name]}: ${onWhite(c[name]).toFixed(2)}`);
});

test("the lila and the mostaza, too light for a module, are never one: only the mark wears them", () => {
  const c = colours();
  for (const light of [BRAND.lila, BRAND.mostaza]) {
    assert.ok(onWhite(light) < 4.5);
    for (const name of DRAWN) assert.notEqual(c[name], light, name);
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
  // The pairing dialog's QR wears it.
  assert.match(fs.readFileSync(__dirname + "/../src/features/pairing/PairDeviceDialog.tsx", "utf8"), /<QrCode [^>]*mark=\{<SidevoiceTile \/>\}/);
});

test("a forced-colours mode and printing leave the tile as it is", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /forced-color-adjust: none;/);
  assert.match(tile, /print-color-adjust: exact;/);
});

test("the radius is the card's at most, and never wider than the quiet zone, unless the editor's nested card sets each corner", () => {
  // The looks': no rounder than the card or the quiet zone. QrCode sets --ui-qr-radius only for the editor's nested card (each
  // corner concentric with what sits in it, the quiet zone away: QrCode.test.tsx holds those radii).
  assert.match(rule(".ui-qr-tile"), /border-radius: var\(--ui-qr-radius, min\(var\(--sv-radius-xl\), var\(--ui-qr-zone, 0px\)\)\);/);
  assert.ok(!/--ui-qr-radius:/.test(rule(".ui-qr-tile")), "the sheet never sets the nested radius itself");
});

test("the tile takes its size, and shrinks with a narrower container: one column no wider than it", () => {
  assert.match(rule(".ui-qr-tile"), /width: var\(--ui-qr-size, 192px\); max-width: 100%; aspect-ratio: 1;/);
  assert.match(rule(".ui-qr"), /grid-template-columns: minmax\(0, 1fr\);/);
});
