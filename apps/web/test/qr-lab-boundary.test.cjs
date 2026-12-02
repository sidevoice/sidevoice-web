const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The product's QR (ui/primitives/QrCode.tsx) is one look; every other way to draw it is the catalogue's QR editor's
 * (QrCodeLab.tsx and the shapes it draws with, qr-eye-shapes.ts), which the app must not carry (T54). What keeps it out:
 * QrCode's files never name the editor's, nothing the app builds draws the editor, and what the editor's files compute as
 * they load is marked pure, so the barrel's export of them shakes out of the app's build. This is a convention guard; the
 * proof is the build itself (the app's bundle had none of the editor's code or the decoder when T54 checked it). */

const SRC = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(SRC, file), "utf8");
/** A file's code without its comments (which may name anything), but its pure annotations. */
const code = (text) => text.replace(/\/\*(?! @__PURE__ \*\/)[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const importsOf = (text) => [...text.matchAll(/\bfrom\s+"([^"]+)"|\bimport\(\s*"([^"]+)"\s*\)/g)].map(([, a, b]) => a ?? b);

test("QrCode's own files never name the editor's: its drawing is the core's and the product's eye alone", () => {
  for (const file of ["ui/primitives/QrCode.tsx", "ui/primitives/qr-symbol.tsx", "ui/primitives/qr-eyes.ts"]) {
    const imports = importsOf(read(file));
    for (const editor of ["./QrCodeLab", "./qr-eye-shapes", "qr", "qr/decode.js"]) assert.ok(!imports.includes(editor), `${file} imports ${editor}`);
  }
});

test("nothing the app builds draws the editor: only the catalogue, stories and tests name it", () => {
  const EDITOR = /\b(QrCodeLab|QrEyeSwatch|qrLayout|qrMarkBudget|QR_FINAL_TUNING|QR_EYE_FRAMES|QR_EYE_PUPILS|QR_MODULE_SHAPES|QR_CARDS|QR_MARK_EDGES)\b/;
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name), rel = path.relative(SRC, full).split(path.sep).join("/");
      if (entry.isDirectory()) { if (rel !== "design-system" && rel !== "test") walk(full); continue; }
      if (!/\.[cm]?[jt]sx?$/.test(entry.name) || /\.(test|stories)\.[jt]sx?$|\.test-util\.[jt]sx?$/.test(entry.name)) continue;
      // The editor's own files, and the barrel that is its door.
      if (["ui/primitives/QrCodeLab.tsx", "ui/primitives/qr-eye-shapes.ts", "ui/primitives/index.ts"].includes(rel)) continue;
      if (EDITOR.test(code(fs.readFileSync(full, "utf8")))) found.push(rel);
    }
  };
  walk(SRC);
  assert.deepEqual(found, []);
});

test("what the editor's files compute as they load is marked pure, so an app that never reads it keeps none of it", () => {
  assert.match(read("ui/primitives/QrCodeLab.tsx"), /export const QR_FINAL_TUNING: QrTuning = \/\* @__PURE__ \*\/ finalTuning\(\);/);
  assert.match(read("ui/primitives/qr-eye-shapes.ts"), /const LOGO = \/\* @__PURE__ \*\/ logoOf\(\);/);
  assert.match(read("ui/icons/Icons.tsx"), /export const SIDEVOICE_TILE_BARS = \/\* @__PURE__ \*\/ tileBars\(\);/);
  // Nothing else runs at the top of the editor's files: their other top-level values are literals and functions.
  for (const file of ["ui/primitives/QrCodeLab.tsx", "ui/primitives/qr-eye-shapes.ts"]) {
    // A call in a value made as the file loads; an arrow function's body may call (it runs when called, not as the file loads).
    const calls = [...code(read(file)).matchAll(/^(?:export )?const (\w+)(?:: [^=]+)? = (?!\/\* @__PURE__ \*\/)(?!\(.*=>|\w+ =>)([^;\n]*\b[A-Za-z_]\w*\()/gm)].map(([, name]) => name);
    assert.deepEqual(calls, [], file);
  }
});
