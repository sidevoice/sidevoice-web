const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The product's QR (ui/primitives/QrCode.tsx) is one look; every other way to draw it is the catalogue's QR editor's
 * (ui/lab: QrCodeLab.tsx and the shapes it draws with), which the app must not carry (T54). It is kept out structurally: the
 * editor sits behind its own door (`@sidevoice/ui/lab`), which no other door re-exports and which only the catalogue
 * (src/design-system), stories and tests import — lint's ui/boundary refuses it anywhere else (test/ui-lint.test.cjs) —, so
 * the app's module graph never reaches it and no tree-shaking is relied on. What the icons compute for the editor alone is
 * marked pure, since the icons are in the app. */

const SRC = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(SRC, file), "utf8");
/** A file's code without its comments (which may name anything). */
const code = (text) => text.replace(/\/\*(?! @__PURE__ \*\/)[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
/** What a file imports: import/export … from, import(), require(). */
const importsOf = (text) => [...code(text).matchAll(/\bfrom\s+"([^"]+)"|\bimport\(\s*"([^"]+)"\s*\)|\brequire\(\s*"([^"]+)"\s*\)|^\s*import\s+"([^"]+)"/gm)].map((m) => m.slice(1).find(Boolean));

test("QrCode's own files name nothing of the editor's, nor the decoder", () => {
  for (const file of ["ui/primitives/QrCode.tsx", "ui/primitives/qr-symbol.tsx", "ui/primitives/qr-eyes.ts"]) {
    for (const spec of importsOf(read(file))) assert.ok(!/(^|\/)lab(\/|$)|^qr(\/|$)/.test(spec), `${file} imports ${spec}`);
  }
});

test("no other door opens onto the lab", () => {
  for (const door of ["ui/index.ts", "ui/primitives/index.ts", "ui/composites/index.ts", "ui/icons/index.ts"]) {
    for (const spec of importsOf(read(door))) assert.ok(!/(^|\/)lab(\/|$)/.test(spec), `${door} re-exports ${spec}`);
  }
});

test("only the catalogue, stories, tests and the lab itself import the lab", () => {
  const lab = path.join(SRC, "ui", "lab");
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name), rel = path.relative(SRC, full).split(path.sep).join("/");
      if (entry.isDirectory()) { walk(full); continue; }
      if (!/\.[cm]?[jt]sx?$/.test(entry.name)) continue;
      if (rel.startsWith("design-system/") || rel.startsWith("ui/lab/") || /\.(test|stories)\.[jt]sx?$|\.test-util\.[jt]sx?$/.test(entry.name)) continue;
      for (const spec of importsOf(fs.readFileSync(full, "utf8"))) {
        const target = spec.startsWith(".") ? path.resolve(dir, spec) : null;
        if (spec === "@sidevoice/ui/lab" || (target && (target === lab || target.startsWith(lab + path.sep)))) found.push(`${rel}: ${spec}`);
      }
    }
  };
  walk(SRC);
  assert.deepEqual(found, []);
  // The test sees what it looks for: the catalogue's editor does import it.
  assert.ok(importsOf(read("design-system/QrCodeEditor.stories.tsx")).includes("@sidevoice/ui/lab"));
});

test("the brand tile's bars, which only the editor's logo pupil reads, are read by a call marked pure: the app keeps none of it", () => {
  assert.match(read("ui/icons/Icons.tsx"), /export const SIDEVOICE_TILE_BARS = \/\* @__PURE__ \*\/ tileBars\(\);/);
});
