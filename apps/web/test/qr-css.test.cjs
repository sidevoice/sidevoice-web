const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The QR code's tile (ui/primitives/QrCode.tsx) is what a camera reads: white, ink modules, in every theme, palette and
 * contrast mode; its radius never past the quiet zone; it shrinks with a narrow container. jsdom reads no stylesheet, so
 * these are held here. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("ui/styles/components.css");
const rule = (selector) => {
  const found = [...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, head]) => head.trim() === selector);
  assert.ok(found, selector);
  return found[2];
};

test("the tile is white and the modules ink, fixed colours, never a theme's or a palette's", () => {
  const tile = rule(".ui-qr-tile");
  assert.match(tile, /background: #ffffff;/);
  assert.match(tile, /--ui-qr-ink: #1b1d24;/);
  assert.match(rule(".ui-qr-tile path"), /^ ?fill: var\(--ui-qr-ink\);/);
  // Nothing restyles the tile or its modules anywhere else: no theme, palette or other override.
  const elsewhere = [...ui.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, head]) => head.trim()).filter((head) => /\.ui-qr-(tile|mark)\b/.test(head));
  assert.deepEqual(elsewhere, [".ui-qr-tile", ".ui-qr-tile svg", ".ui-qr-tile path", ".ui-qr-mark", ".ui-qr-mark > *"]);
  for (const sheet of ["ui/styles/tokens.css", "ui/styles/base.css"]) assert.ok(!read(sheet).includes("ui-qr"), sheet);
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
