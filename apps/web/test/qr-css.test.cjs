const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The QR code's tile (ui/primitives/QrCode.tsx) is what a camera reads: white, its modules and eyes dark on it in every
 * look, fixed colours in every theme, palette and contrast mode; its radius never past the quiet zone; it shrinks with a
 * narrow container. jsdom reads no stylesheet, so these are held here. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("ui/styles/components.css");
const rule = (selector) => {
  const found = [...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, head]) => head.trim() === selector);
  assert.ok(found, selector);
  return found[2];
};
const LOOKS = ["square", "rounded", "dots", "ink"];
/** A look's custom properties: the tile's, then its own over them, each resolved down to a colour (--sv-voice, the brand's
 *  mostaza token, the same in every theme, as the tokens give it). */
function colours(look) {
  const props = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
  const tokens = read("ui/styles/tokens.css");
  const voice = tokens.match(/--sv-voice: (#[0-9a-f]{6});/)[1];
  const own = ui.includes(`.ui-qr-tile[data-look="${look}"] {`) ? props(rule(`.ui-qr-tile[data-look="${look}"]`)) : {};
  const vars = { "--sv-voice": voice, ...props(rule(".ui-qr-tile")), ...own };
  const resolve = (value, depth = 0) => (depth > 8 ? value : value.replace(/var\((--[\w-]+)\)/g, (_, name) => resolve(vars[name], depth + 1)));
  return Object.fromEntries(Object.keys(vars).map((name) => [name, resolve(vars[name])]));
}
const luminance = (hex) => {
  const channel = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const onWhite = (hex) => 1.05 / (luminance(hex) + 0.05);

test("the tile is white in every look, its colours fixed, never a theme's or a palette's", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /background: #ffffff;/);
  assert.match(tile, /--ui-qr-ink: #1b1d24;/);
  assert.match(tile, /--ui-qr-brand: #4a2f6b;/);
  // Every colour the symbol is drawn with is spelt here, or is the brand's mostaza token: no theme's token.
  for (const look of LOOKS) for (const [name, value] of Object.entries(colours(look)))
    if (name.startsWith("--ui-qr-") && !["--ui-qr-size", "--ui-qr-zone"].includes(name)) assert.match(value, /^#[0-9a-f]{6}$/, `${look} ${name}: ${value}`);
  // Nothing restyles the tile or its parts anywhere else: no theme, palette or other override.
  const elsewhere = [...ui.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, head]) => head.trim()).filter((head) => /\.ui-qr-(tile|mark|eyes|badge|modules)\b/.test(head));
  assert.deepEqual(elsewhere, [".ui-qr-tile", '.ui-qr-tile[data-look="dots"]', '.ui-qr-tile[data-look="ink"]', ".ui-qr-tile > svg", ".ui-qr-eyes",
    '.ui-qr-tile[data-look="ink"] .ui-qr-badge', ".ui-qr-mark", '.ui-qr-tile:not([data-look="ink"]) > .ui-qr-mark', ".ui-qr-mark > *", '.ui-qr-tile[data-look="ink"] > .ui-qr-mark > *']);
  for (const sheet of ["ui/styles/tokens.css", "ui/styles/base.css"]) assert.ok(!read(sheet).includes("ui-qr"), sheet);
});

test("every module and eye is dark enough on the white for a camera, in every look: 4.5:1 at the least", () => {
  for (const look of LOOKS) {
    const c = colours(look);
    // The gradient's two ends (everything between is darker than the lighter), and the eyes.
    for (const name of ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye"]) assert.ok(onWhite(c[name]) >= 4.5, `${look} ${name} ${c[name]}: ${onWhite(c[name]).toFixed(2)}`);
    // The eyes as dark as the berenjena at least: a reader finds the symbol by them (a lighter violet loses them sooner).
    assert.ok(onWhite(c["--ui-qr-eye"]) >= onWhite("#4a2f6b") - 0.01, `${look} eyes`);
  }
  // Ink is the look before: ink all over.
  const ink = colours("ink");
  for (const name of ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye"]) assert.ok(onWhite(ink[name]) >= onWhite("#4a2f6b"), name);
  assert.equal(ink["--ui-qr-deep"], "#1b1d24");
});

test("the mostaza, too light for a module (2.1:1), goes only on the badge", () => {
  const voice = colours("dots")["--sv-voice"];
  assert.ok(onWhite(voice) < 4.5);
  for (const look of LOOKS) {
    const c = colours(look);
    for (const name of ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye"]) assert.notEqual(c[name], voice, `${look} ${name}`);
  }
  assert.match(rule('.ui-qr-tile[data-look="dots"]'), /--ui-qr-badge-to: var\(--sv-voice\);/);
});

test("the mark is white on a brand look's badge, its other voice too; on ink's white badge, the brand's colours", () => {
  assert.match(rule(".ui-qr-tile"), /--ui-qr-mark: #ffffff;/);
  assert.match(rule(".ui-qr-mark"), /color: var\(--ui-qr-mark\);/);
  assert.match(rule('.ui-qr-tile:not([data-look="ink"]) > .ui-qr-mark'), /--sv-voice: currentColor;/);
  const ink = rule('.ui-qr-tile[data-look="ink"]');
  assert.match(ink, /--ui-qr-mark: var\(--ui-qr-brand\);/);
  for (const end of ["from", "via", "to"]) assert.match(ink, new RegExp(`--ui-qr-badge-${end}: #ffffff;`));
  // Ink's badge edge: the brand's hue, at most a sixth of it.
  const edge = rule('.ui-qr-tile[data-look="ink"] .ui-qr-badge');
  for (const alpha of edge.matchAll(/\/ (\d+)%/g)) assert.ok(Number(alpha[1]) <= 16, edge);
});

test("a forced-colours mode and printing leave the tile as it is", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /forced-color-adjust: none;/);
  assert.match(tile, /print-color-adjust: exact;/);
});

test("the radius is the card's at most, and never wider than the quiet zone", () => {
  assert.match(rule(".ui-qr-tile"), /border-radius: min\(var\(--sv-radius-xl\), var\(--ui-qr-zone, 0px\)\);/);
});

test("the tile takes its size, and shrinks with a narrower container: one column no wider than it", () => {
  assert.match(rule(".ui-qr-tile"), /width: var\(--ui-qr-size, 192px\); max-width: 100%; aspect-ratio: 1;/);
  assert.match(rule(".ui-qr"), /grid-template-columns: minmax\(0, 1fr\);/);
});
