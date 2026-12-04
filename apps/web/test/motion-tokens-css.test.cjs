const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The components move on one scale (T39): every time and curve a component's transition or animation names is a motion
 * token of ui/styles/tokens.css (--sv-dur-*, --sv-ease*, --sv-spring-*) or derived from one (calc), never a number or a
 * curve of its own — so the system speeds up or slows down together, reduced motion shortens it in one place, and the
 * catalogue's slow motion (Foundations/Motion › In components) slows all of it. What is allowed besides: 0s (a jump, a
 * discrete flip at the end), `linear` and `steps()` (a spinner, a progress fill, a colour crossfade, a blink), and a loop's
 * own period (an `infinite` animation, or any time of a second or more: a spinner's turn, a dot's blink — a rhythm, not a
 * transition's time, which stays under 300ms). A transition that names a time and no curve takes the engine's `ease`, a
 * curve of its own too. The product's feature sheets are not held to it yet (the shell's and the call's motion is theirs). */

const SRC = path.join(__dirname, "../src");
/** The stylesheets held to it: the components', and the voice note's (TryTake), which this pass moved onto the scale. */
const FILES = ["ui/styles/components.css", "features/settings/try-take.css"];
const MOTION = /^(transition|animation)(-(duration|delay|timing-function))?$/;
// A time that is not 0: 120ms, .2s, 1.5s.
const TIME = /(?<![\w.-])(?!0+(?:\.0+)?m?s\b)\d*\.?\d+m?s\b/g;
/** The times written in an item, in ms. */
const times = (item) => [...item.matchAll(TIME)].map(([time]) => (time.endsWith("ms") ? parseFloat(time) : parseFloat(time) * 1000));
// A curve named in place: the keywords (but in a token's name), cubic-bezier(), a spring's linear() points.
const CURVE = /(?<![\w-])(ease(-in-out|-in|-out)?|cubic-bezier\(|linear\(\s*\d)(?![\w-])/;

/** Every declaration in `css` (comments out), with its property and value. */
function declarations(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  for (const match of text.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) found.push({ property: match[1], value: match[2].trim() });
  return found;
}

/** A value's items at its top level (the commas of a shorthand list, not those inside var() or calc()). */
function items(value) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === "(") depth += 1;
    else if (value[i] === ")") depth -= 1;
    else if (value[i] === "," && depth === 0) { out.push(value.slice(start, i).trim()); start = i + 1; }
  }
  out.push(value.slice(start).trim());
  return out;
}

/** What is wrong with one motion declaration: a raw time, a raw curve, or a time with no curve (the engine's ease). */
function offences({ property, value }) {
  if (!MOTION.test(property)) return [];
  const found = [];
  for (const item of items(value)) {
    const loop = /\binfinite\b/.test(item);
    const written = times(item);
    if (written.some((ms) => ms < 1000) && !loop) found.push(`a time of its own (${item})`);
    if (CURVE.test(item)) found.push(`a curve of its own (${item})`);
    const shorthand = property === "transition" || property === "animation";
    const timed = /var\(--[\w-]+\)|calc\(/.test(item) || written.length > 0;
    const curved = /var\(--sv-(ease|spring)[\w-]*\)|\blinear\b|steps\(|var\(--ui-[\w-]+\)/.test(item);
    const discrete = /allow-discrete/.test(item) || /^(none|initial|unset|inherit)$/.test(item);
    if (shorthand && timed && !curved && !CURVE.test(item) && !discrete && !/^[\w-]+\s+0m?s\b/.test(item) && !/^var\(--[\w-]+\)$/.test(item))
      found.push(`a time with no curve: the engine's ease (${item})`);
  }
  return found;
}

test("the check finds what it is for", () => {
  assert.deepEqual(offences({ property: "transition", value: "opacity 160ms var(--sv-ease-out)" }), ["a time of its own (opacity 160ms var(--sv-ease-out))"]);
  assert.deepEqual(offences({ property: "transition", value: "opacity var(--sv-dur-fast) ease" }), ["a curve of its own (opacity var(--sv-dur-fast) ease)"]);
  assert.deepEqual(offences({ property: "transition", value: "opacity var(--sv-dur-fast)" }), ["a time with no curve: the engine's ease (opacity var(--sv-dur-fast))"]);
  assert.deepEqual(offences({ property: "transition-timing-function", value: "cubic-bezier(.4, 0, .2, 1)" }).length, 1);
  assert.deepEqual(offences({ property: "transition", value: "translate var(--sv-spring-snappy-dur) var(--sv-spring-snappy), visibility 0s linear var(--sv-dur-swap)" }), []);
  assert.deepEqual(offences({ property: "animation", value: "ui-spin .7s linear infinite" }), [], "a loop's period");
  assert.deepEqual(offences({ property: "animation", value: "sv-dot-blink 1.2s ease-in-out infinite" }), ["a curve of its own (sv-dot-blink 1.2s ease-in-out infinite)"]);
  assert.deepEqual(offences({ property: "transition", value: "rotate var(--ui-chevron-in)" }), []);
  assert.deepEqual(offences({ property: "transition", value: "none" }), []);
  assert.deepEqual(offences({ property: "transition-duration", value: "0s" }), []);
  assert.deepEqual(offences({ property: "color", value: "red" }), []);
  assert.deepEqual(offences({ property: "animation-duration", value: "2s" }), [], "a loop's slower period");
});

test("every component's transition and animation names its time and curve from the motion tokens", () => {
  const found = FILES.flatMap((file) => declarations(fs.readFileSync(path.join(SRC, file), "utf8"))
    .flatMap((declaration) => offences(declaration).map((offence) => `${file}: ${declaration.property}: ${offence}`)));
  assert.deepEqual(found, [], "name a motion token (ui/styles/tokens.css), or a calc of one, never a number or a curve of its own");
});
