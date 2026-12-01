#!/usr/bin/env node
/* Writes the icon-set candidates' files (src/ui/icons/sets/<file>.ts) from their table (sets/map.ts): only the drawings the
 * table names, taken from each set's Iconify JSON package at the version the table pins. The packages are not dependencies
 * of the web: the drawings are copied into the files once, and the packages are fetched only to write them, into a folder
 * of their own (`--from <folder>`, by default the system's temporary folder), with npm, when a pinned version is missing there.
 *
 *   npm run icons:sets              write the files
 *   npm run icons:sets -- --check   say which files differ from what the table makes, and fail if any does
 *
 * What it writes is checked: every meaning has a drawing, each drawing is plain shapes (path, circle, rect…, with drawing
 * attributes only: what the page injects as markup), a line set's own line is lifted off its drawings so the page can set it,
 * and a drawing it fills had a fill to change. Needs a Node that runs TypeScript (22.18 or later). The files' hash (their
 * TABLE_HASH, held by the web's tests) covers the table; a change to this script is seen by `--check` only. */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`icon-sets: Node ${process.versions.node} cannot run TypeScript; use 22.18 or later.`);
  process.exit(1);
}
const { CANDIDATES, ICON_KEYS, SET_FILES, tableOf } = await import("../src/ui/icons/sets/map.ts");

const WEB = fileURLToPath(new URL("..", import.meta.url));
const OUT = path.join(WEB, "src/ui/icons/sets");
const args = process.argv.slice(2);
const check = args.includes("--check");
const fromAt = args.indexOf("--from");
const FROM = fromAt >= 0 ? path.resolve(args[fromAt + 1]) : path.join(tmpdir(), "sidevoice-icon-sets");

/** The pinned packages, in FROM: when one is missing or at another version, every pin is installed there at once (npm
 *  keeps only what it is told to install: installing just the missing one would take the others away). */
function packages() {
  const pins = Object.fromEntries(Object.values(CANDIDATES).map((c) => [c.package, c.version]));
  const require = createRequire(path.join(FROM, "package.json"));
  const version = (name) => { try { return require(`${name}/package.json`).version; } catch { return null; } };
  const missing = Object.entries(pins).filter(([name, pinned]) => version(name) !== pinned).map(([name, pinned]) => `${name}@${pinned}`);
  if (missing.length) {
    mkdirSync(FROM, { recursive: true });
    writeFileSync(path.join(FROM, "package.json"), JSON.stringify({ private: true, dependencies: pins }, null, 2) + "\n");
    console.log(`fetching ${missing.join(", ")} into ${FROM}`);
    const windows = process.platform === "win32";
    const npm = spawnSync("npm", ["install", "--prefix", windows ? `"${FROM}"` : FROM, "--no-package-lock", "--ignore-scripts", "--no-audit", "--no-fund"],
      { stdio: "inherit", shell: windows });
    if (npm.status !== 0) throw new Error(`npm install into ${FROM} failed (its output is above)`);
  }
  return (name) => require(`${name}/icons.json`);
}

/** What moves or reshapes a drawing outside its body: none of the table's may carry it (it would be lost here). */
const TRANSFORMS = ["rotate", "hFlip", "vFlip", "left", "top", "width", "height"];
/** A drawing by name, through the set's aliases, drawn on the set's own square as it is. */
function drawingOf(json, name) {
  let at = name;
  for (let hops = 0; !json.icons[at]; hops++) {
    const alias = json.aliases?.[at];
    if (!alias || hops > 8) throw new Error(`${json.prefix}:${name} is not in the set`);
    if (TRANSFORMS.some((key) => key in alias)) throw new Error(`${json.prefix}:${name} is an alias that turns, moves or resizes its drawing`);
    at = alias.parent;
  }
  const icon = json.icons[at];
  if (TRANSFORMS.some((key) => key !== "width" && key !== "height" && icon[key])) throw new Error(`${json.prefix}:${name} is turned or moved`);
  return { body: icon.body, width: icon.width ?? json.width ?? 16, height: icon.height ?? json.height ?? 16 };
}

const SHAPES = new Set(["path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "g"]);
const ATTRIBUTES = new Set(["d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
  "stroke-dashoffset", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "opacity", "fill-opacity",
  "stroke-opacity", "fill-rule", "clip-rule", "transform", "color"]);
/** Plain shapes and drawing attributes only, and every colour the text's: nothing else is injected into the page. */
function checkMarkup(body, where) {
  for (const [, closing, tag, attributes] of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g)) {
    if (!SHAPES.has(tag)) throw new Error(`${where}: <${tag}> is not a plain shape`);
    if (closing) continue;
    for (const [, name, value] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) {
      if (!ATTRIBUTES.has(name)) throw new Error(`${where}: ${name}= is not a drawing attribute`);
      if ((name === "fill" || name === "stroke" || name === "color") && !/^(none|currentColor)$/.test(value)) throw new Error(`${where}: ${name}="${value}" is a colour of its own`);
    }
    const rest = attributes.replace(/([\w:-]+)="[^"]*"/g, "").replace(/[\s/]/g, "");
    if (rest) throw new Error(`${where}: unexpected markup ${JSON.stringify(rest)}`);
  }
  if (/[<>]/.test(body.replace(/<[^>]*>/g, ""))) throw new Error(`${where}: stray markup`);
}

function build(file, load) {
  const candidate = CANDIDATES[file.set];
  const json = load(candidate.package);
  const weight = candidate.weights?.[file.line];
  const bodies = [];
  const icons = {};
  const struck = [];
  const kept = [];
  for (const key of ICON_KEYS) {
    const pick = candidate.icons[key];
    const { name: base, strike = false, fill = false } = typeof pick === "string" ? { name: pick } : pick;
    // A fill set's weight is a suffix of every name; a filled drawing (`-fill`) is its own weight.
    const name = weight && !base.endsWith("-fill") ? base + weight.suffix : base;
    const where = `${file.file} ${key} (${json.prefix}:${name})`;
    const drawing = drawingOf(json, name);
    if (drawing.width !== candidate.grid || drawing.height !== candidate.grid) throw new Error(`${where}: drawn on ${drawing.width}×${drawing.height}, not the set's ${candidate.grid}`);
    let body = drawing.body;
    checkMarkup(body, where);
    if (candidate.line !== undefined) {
      // The set's own line comes off, for the svg's to take; any other line the drawing keeps (it is part of the drawing).
      body = body.replace(/ stroke-width="([^"]*)"/g, (all, width) => (Number(width) === candidate.line ? "" : (kept.push(`${key} ${width}`), all)));
    }
    if (fill) {
      if (!/fill="none"/.test(body)) throw new Error(`${where}: nothing to fill`);
      body = body.replace(/fill="none"/g, 'fill="currentColor"');
    }
    let index = bodies.findIndex((entry) => entry.body === body);
    if (index < 0) { index = bodies.length; bodies.push({ body, name }); }
    icons[key] = index;
    if (strike) struck.push(key);
  }
  const hash = createHash("sha256").update(tableOf(file)).digest("hex");
  const label = file.line === "room" ? `${candidate.label}, at the room's line (${weight?.suffix.slice(1) ?? "2.2"})` : candidate.label;
  const stroke = weight ? weight.stroke : candidate.line;
  const text = `/* Generated by scripts/icon-sets.mjs (\`npm run icons:sets\`) from sets/map.ts: do not edit.
 * ${label}: ${candidate.package} ${candidate.version}, by ${candidate.author}, ${candidate.license} (${candidate.source};
 * THIRD_PARTY_NOTICES.md). Only the drawings the table names. */
import type { IconSetData } from "../icon-sets";

/** sha-256 of this file's table (sets/map.ts tableOf): the test fails a file its table has moved away from. */
export const TABLE_HASH = "${hash}";

const drawings = [
${bodies.map(({ body, name }) => `  /* ${name} */ ${JSON.stringify(body)},`).join("\n")}
];

const set: IconSetData = {
  grid: ${candidate.grid},
  fill: ${weight ? "true" : "false"},
  stroke: ${stroke},
  icons: {
${ICON_KEYS.map((key) => `    ${key}: drawings[${icons[key]}],`).join("\n")}
  },
  struck: [${struck.map((key) => JSON.stringify(key)).join(", ")}],
};
export default set;
`;
  return { text, kept, count: bodies.length };
}

const load = packages();
let stale = 0;
for (const file of SET_FILES) {
  const { text, kept, count } = build(file, load);
  const target = path.join(OUT, `${file.file}.ts`);
  const same = existsSync(target) && readFileSync(target, "utf8") === text;
  if (check) { if (!same) { stale++; console.log(`${file.file}.ts differs from its table`); } continue; }
  if (!same) writeFileSync(target, text);
  console.log(`${file.file}.ts: ${count} drawings for ${ICON_KEYS.length} meanings${same ? " (unchanged)" : ""}${kept.length ? `; lines kept: ${kept.join(", ")}` : ""}`);
}
if (stale) process.exit(1);
