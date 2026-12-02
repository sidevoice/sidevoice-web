const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The transcript is one surface wherever it stands (operator 2026-12-02, closing the room's composition: the same tone on a
 * phone as on a desktop). Docked beside the call on a desktop, over the call in a compact window, a sheet on a phone: its
 * ground, its edge's colour, its ink (and every --tr-* ink inside it) and its shadow are one, in light and in Grafito; only its
 * place, size and corner change. Checked as a page would cascade it: every stylesheet the room loads, each layout's media
 * queries, the open panel in its place in the room (#root > .room-shell > main.call-layout > section#transcript), the custom
 * properties resolved where they are declared. A rule anywhere that paints the sheet or the overlay apart (or a token
 * redefined for one layout) makes them differ, and fails here. */
const src = path.join(__dirname, "../src");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith(".css") ? [path.join(dir, e.name)] : []);
// As the room's page loads them (src/main.tsx): the avatars' palette and drawing, the module (tokens, base, components), the
// page, then every feature's own and the app's (in name order: the real order is the imports', which only matters between two
// rules of the same weight in different sheets, and no sheet but transcript.css paints the panel). The catalogue's, the
// playground's and the floating card's sheets are not the room's.
const FIRST = ["styles/tokens.css", "styles/call.css", "styles/bichos.css", "styles/fonts.css", "ui/styles/tokens.css", "ui/styles/base.css", "ui/styles/components.css", "styles/app.css"];
const SHEETS = [...FIRST, ...["features", "app"].flatMap((dir) => walk(path.join(src, dir))).map((file) => path.relative(src, file).split(path.sep).join("/")).sort()];

/* ---------- a stylesheet, as rules: selectors, declarations and the media queries around them ---------- */
function parse(text, file) {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let i = 0;
  const skip = () => { let depth = 1; while (i < css.length && depth) { const c = css[i++]; if (c === "{") depth++; else if (c === "}") depth--; } };
  const block = (media) => {
    let prelude = "";
    while (i < css.length) {
      const c = css[i++];
      if (c === "{") {
        const head = prelude.trim(); prelude = "";
        if (head.startsWith("@media")) block([...media, head.slice(6).trim()]);
        else if (head.startsWith("@supports")) { if (/^@supports\s+not\b/.test(head)) skip(); else block(media); }
        else if (head.startsWith("@layer")) block(media);
        else if (head.startsWith("@")) skip(); // keyframes, @property, @container (a container's size is no layout's), @starting-style…
        else rules.push({ file, selectors: split(head.replace(/\s+/g, " ")), decls: declarations(body()), media });
      } else if (c === "}") return;
      else if (c === ";" && prelude.trim().startsWith("@")) prelude = "";
      else prelude += c;
    }
  };
  const body = () => { let text = "", depth = 0; while (i < css.length) { const c = css[i++]; if (c === "{") depth++; if (c === "}") { if (!depth) return text; depth--; } text += c; } return text; };
  block([]);
  return rules;
}
/** `text` split at the commas (or `separator`) outside parentheses, brackets and quotes. */
function split(text, separator = ",") {
  const parts = []; let depth = 0, quote = null, part = "";
  for (const c of text) {
    if (quote) { if (c === quote) quote = null; part += c; continue; }
    if (c === '"' || c === "'") { quote = c; part += c; continue; }
    if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth--;
    if (c === separator && !depth) { parts.push(part.trim()); part = ""; } else part += c;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}
function declarations(text) {
  return split(text, ";").flatMap((decl) => {
    const at = decl.indexOf(":"); if (at < 0) return [];
    const value = decl.slice(at + 1).trim();
    return [{ prop: decl.slice(0, at).trim(), value: value.replace(/\s*!important$/, ""), important: /!important$/.test(value) }];
  });
}

/* ---------- media queries, for one layout ---------- */
function mediaMatches(condition, env) {
  return split(condition).some((query) => {
    let q = query.trim(), negate = false;
    if (q.startsWith("not ")) { negate = true; q = q.slice(4); }
    q = q.replace(/^(only\s+)?(screen|all)\s+and\s+/, "").replace(/^(only\s+)?(screen|all)$/, "");
    const ok = !q || q.split(/\s+and\s+/).every((feature) => {
      const [, name, value] = feature.match(/^\(\s*([a-z-]+)\s*(?::\s*([^)]+?)\s*)?\)$/) ?? [];
      assert.ok(name, `a media feature this guard reads: ${feature}`);
      const px = () => parseFloat(value);
      switch (name) {
        case "min-width": return env.width >= px();
        case "max-width": return env.width <= px();
        case "min-height": return env.height >= px();
        case "max-height": return env.height <= px();
        case "pointer": case "any-pointer": return value === env.pointer;
        case "hover": case "any-hover": return value === env.hover;
        case "prefers-reduced-motion": return value === "reduce" ? Boolean(env.reduced) : !env.reduced;
        case "forced-colors": return value !== "active";
        case "orientation": return value === (env.width > env.height ? "landscape" : "portrait");
        case "prefers-color-scheme": return value === "light";
        case "prefers-contrast": return value === "no-preference";
        case "display-mode": return value === "browser";
        default: assert.fail(`a media feature this guard does not know: ${name}`);
      }
    });
    return negate ? !ok : ok;
  });
}

/* ---------- selectors, against one element of the room's chain (its ancestors above it) ---------- */
const COMPOUNDS = new Map();
/** A complex selector as its compounds, left to right, each with the combinator that joins it to the one before. */
function compounds(selector) {
  if (COMPOUNDS.has(selector)) return COMPOUNDS.get(selector);
  const tokens = []; let depth = 0, quote = null, part = "";
  const push = () => { if (part.trim()) tokens.push(part.trim()); part = ""; };
  for (const c of selector) {
    if (quote) { if (c === quote) quote = null; part += c; continue; }
    if (c === '"' || c === "'") { quote = c; part += c; continue; }
    if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth--;
    if (!depth && (c === ">" || c === "+" || c === "~")) { push(); tokens.push(c); continue; }
    if (!depth && /\s/.test(c)) { push(); tokens.push(" "); continue; }
    part += c;
  }
  push();
  const out = []; let pending = null;
  for (const token of tokens) {
    if (token === " ") { if (out.length && pending === null) pending = " "; continue; }
    if (token === ">" || token === "+" || token === "~") { pending = token; continue; }
    out.push({ compound: token, combinator: out.length ? pending : null }); pending = null;
  }
  COMPOUNDS.set(selector, out);
  return out;
}
/** A compound's simple selectors: a type or *, #id, .class, [attribute], :pseudo-class(…), ::pseudo-element. */
function simples(compound) {
  const out = []; let i = 0;
  while (i < compound.length) {
    let j = i + 1;
    if (compound[i] === "[") { let depth = 1; while (j < compound.length && depth) { if (compound[j] === "[") depth++; else if (compound[j] === "]") depth--; j++; } }
    else if (compound[i] === ":") {
      if (compound[j] === ":") j++;
      while (j < compound.length && /[\w-]/.test(compound[j])) j++;
      if (compound[j] === "(") { let depth = 0; do { if (compound[j] === "(") depth++; else if (compound[j] === ")") depth--; j++; } while (j < compound.length && depth); }
    } else while (j < compound.length && /[\w-]/.test(compound[j])) j++;
    out.push(compound.slice(i, j)); i = j;
  }
  return out;
}
function matchesCompound(compound, chain, at) {
  const el = chain[at];
  return simples(compound).every((s) => {
    if (s === "*") return true;
    if (s.startsWith("::")) return false; // a pseudo-element is not the element
    if (s.startsWith("#")) return el.id === s.slice(1);
    if (s.startsWith(".")) return el.classes.includes(s.slice(1));
    if (s.startsWith("[")) {
      const m = s.match(/^\[\s*([\w-]+)\s*(?:([~^$*|]?=)\s*("[^"]*"|'[^']*'|[^\]\s]+))?\s*[is]?\s*\]$/);
      if (!m) return false;
      const [, name, op, raw] = m;
      const actual = el.attrs[name], want = raw?.replace(/^["']|["']$/g, "");
      if (actual === undefined) return false;
      if (!op) return true;
      return op === "=" ? actual === want : op === "^=" ? actual.startsWith(want) : op === "$=" ? actual.endsWith(want) : op === "*=" ? actual.includes(want)
        : op === "~=" ? actual.split(/\s+/).includes(want) : actual === want || actual.startsWith(want + "-");
    }
    if (s.startsWith(":")) {
      const [, name, args] = s.match(/^:([\w-]+)(?:\((.*)\))?$/);
      if (name === "root") return Boolean(el.root);
      if (name === "not") return !split(args).some((selector) => matchesAt(selector, chain, at));
      if (name === "is" || name === "where") return split(args).some((selector) => matchesAt(selector, chain, at));
      return false; // a state (hover, focus, open…), :has() or a position: not the open panel at rest
    }
    return el.tag === s.toLowerCase();
  });
}
/** Whether `selector` matches chain[at], its ancestors chain[0..at-1]. */
function matchesAt(selector, chain, at) {
  const parts = compounds(selector);
  const walk = (index, position) => {
    if (!matchesCompound(parts[index].compound, chain, position)) return false;
    if (index === 0) return true;
    const combinator = parts[index].combinator;
    if (combinator === ">") return position > 0 && walk(index - 1, position - 1);
    if (combinator === " ") { for (let up = position - 1; up >= 0; up--) if (walk(index - 1, up)) return true; return false; }
    return false; // siblings are not modelled: none of the chain's elements has a sibling rule that paints the panel
  };
  return walk(parts.length - 1, at);
}
function specificity(selector) {
  let a = 0, b = 0, c = 0;
  for (const { compound } of compounds(selector)) {
    for (const s of simples(compound)) {
      if (s === "*") continue;
      if (s.startsWith("::")) c++;
      else if (s.startsWith("#")) a++;
      else if (s.startsWith(".") || s.startsWith("[")) b++;
      else if (s.startsWith(":")) {
        const [, name, args] = s.match(/^:([\w-]+)(?:\((.*)\))?$/);
        if (name === "where") continue;
        if (["not", "is", "has"].includes(name)) {
          const [x, y, z] = split(args).map(specificity).sort((p, q) => compare(q, p))[0];
          a += x; b += y; c += z;
        } else b++;
      } else c++;
    }
  }
  return [a, b, c];
}

/* ---------- the cascade down the room's chain, for one layout and theme ---------- */
const RULES = SHEETS.flatMap((file) => parse(fs.readFileSync(path.join(src, file), "utf8"), file)).map((rule, order) => ({ ...rule, order }));
const chain = (theme, motion = "gpu") => [
  { tag: "html", root: true, id: "", classes: [], attrs: { "data-theme": theme, "data-motion": motion } },
  { tag: "body", id: "", classes: [], attrs: {} },
  { tag: "div", id: "root", classes: [], attrs: { id: "root" } },
  { tag: "div", id: "", classes: ["room-shell"], attrs: { class: "room-shell" } },
  { tag: "main", id: "", classes: ["call-layout"], attrs: { class: "call-layout" } },
  { tag: "section", id: "transcript", classes: ["transcript"], attrs: { id: "transcript", class: "transcript", "data-open": "" } },
];
/** Lexicographic: !important, specificity, the rule's order, the declaration's place in it. */
const compare = (p, q) => { for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] - q[i]; return 0; };
/** The declarations that win on chain[at], by property. */
function cascade(elements, at, env) {
  const won = new Map();
  for (const rule of RULES) {
    if (!rule.media.every((condition) => mediaMatches(condition, env))) continue;
    const matching = rule.selectors.filter((selector) => matchesAt(selector, elements, at));
    if (!matching.length) continue;
    const spec = matching.map(specificity).sort((p, q) => compare(q, p))[0];
    rule.decls.forEach((decl, index) => {
      const rank = [decl.important ? 1 : 0, ...spec, rule.order, index];
      const was = won.get(decl.prop);
      if (!was || compare(rank, was.rank) > 0) won.set(decl.prop, { ...decl, rank, rule });
    });
  }
  return won;
}
/** var() in `value` resolved against `vars` (a custom property's fallback where it has none). */
function resolve(value, vars, seen = new Set()) {
  let out = "", i = 0;
  while (i < value.length) {
    const at = value.indexOf("var(", i);
    if (at < 0) { out += value.slice(i); break; }
    out += value.slice(i, at);
    let depth = 0, end = at + 3;
    for (; end < value.length; end++) { if (value[end] === "(") depth++; else if (value[end] === ")" && !--depth) break; }
    const [name, ...fallback] = split(value.slice(at + 4, end));
    const own = vars.get(name.trim());
    out += own !== undefined && !seen.has(name) ? resolve(own, vars, new Set([...seen, name])) : fallback.length ? resolve(fallback.join(","), vars, seen) : "<unset>";
    i = end + 1;
  }
  return out.replace(/\s+/g, " ").trim();
}
/** The open panel's surface for one layout and theme: its paint, and every --tr-* property it carries, resolved. */
function surface(env, theme, motion = "gpu") {
  const elements = chain(theme, motion);
  let vars = new Map();
  let won;
  for (let at = 0; at < elements.length; at++) {
    won = cascade(elements, at, env);
    const next = new Map(vars);
    // (`initial` on a custom property is no value at all: what reads it takes its fallback.)
    for (const [prop, decl] of won) if (prop.startsWith("--")) { if (decl.value === "initial") next.delete(prop); else next.set(prop, decl.value); }
    // A custom property is computed where it is declared: its var()s read what this element holds.
    for (const [prop, decl] of won) if (prop.startsWith("--") && decl.value !== "initial") next.set(prop, resolve(decl.value, next, new Set([prop])));
    vars = next;
  }
  const paint = (...props) => {
    const decls = props.map((prop) => won.get(prop)).filter(Boolean).sort((p, q) => compare(p.rank, q.rank));
    return decls.length ? decls.at(-1) : null;
  };
  const value = (decl, pick = (v) => v) => (decl ? resolve(pick(decl.value), vars) : "<none>");
  const edge = paint("border", "border-color", "border-top", "border-top-color");
  const words = (v) => split(v, " ").filter(Boolean);
  const edgeColour = (v) => edge.prop === "border-color" || edge.prop === "border-top-color" ? words(v)[0]
    : words(v).filter((part) => !/^(\d|thin$|medium$|thick$|none$|hidden$|solid$|dashed$|dotted$|double$|groove$|ridge$|inset$|outset$)/.test(part)).join(" ") || "currentcolor";
  const out = {
    background: value(paint("background", "background-color")),
    "border-top-color": value(edge, edgeColour),
    color: value(paint("color")),
    "box-shadow": value(paint("box-shadow")),
  };
  // What else changes how the surface reads, said or not (unsaid, the panel draws as it is).
  for (const prop of TONE) out[prop] = won.get(prop) ? resolve(won.get(prop).value, vars) : "(unsaid)";
  for (const [prop, v] of [...vars].sort(([a], [b]) => a.localeCompare(b))) if (prop.startsWith("--tr-") && !MOTION.has(prop)) out[prop] = v;
  return out;
}

/** Besides its paint, what changes the tone the panel reads in: none of them is said on it today, in any layout. */
const TONE = ["opacity", "filter", "backdrop-filter", "mix-blend-mode", "mask", "mask-image"];
/** The transcript's own properties that are no paint: how long it takes to come and go (.28s docked, .25s over the call). */
const MOTION = new Set(["--tr-move"]);

const LAYOUTS = {
  "a desktop (docked)": { width: 1280, height: 800, pointer: "fine", hover: "hover" },
  "a compact window (over the call)": { width: 720, height: 800, pointer: "fine", hover: "hover" },
  "a phone (the sheet)": { width: 390, height: 844, pointer: "coarse", hover: "none" },
  "a touch tablet (the sheet)": { width: 820, height: 1180, pointer: "coarse", hover: "none" },
};

test("the guard reads the room as a page would: the docked panel's place, and each layout's own placing of it", () => {
  // Not vacuous: the layouts do place it apart (the sheet fixed at the foot, the overlay over the call), the panel is found.
  const positions = Object.fromEntries(Object.entries(LAYOUTS).map(([name, env]) => {
    const won = cascade(chain("light"), 5, env);
    return [name, `${won.get("position")?.value} ${won.get("border-radius")?.value}`];
  }));
  assert.deepEqual(positions, {
    "a desktop (docked)": "relative 22px",
    "a compact window (over the call)": "absolute 22px",
    "a phone (the sheet)": "fixed 26px 26px 0 0",
    "a touch tablet (the sheet)": "fixed 26px 26px 0 0",
  });
});

for (const theme of ["light", "dark"]) {
  test(`${theme}: docked, over the call and as a sheet the transcript is one surface — ground, edge, ink, shadow and every --tr-* ink`, () => {
    // Each layout, moving (the GPU) and held still, with and without reduced motion: one surface in all of them.
    const seen = Object.entries(LAYOUTS).flatMap(([name, env]) => [["gpu", false], ["still", false], ["gpu", true], ["still", true]]
      .map(([motion, reduced]) => [`${name}, ${motion}${reduced ? ", reduced motion" : ""}`, surface({ ...env, reduced }, theme, motion)]));
    const [[first, desktop]] = seen;
    // The panel's own ground and inks, as its tokens say them: no fallback, nothing unset.
    assert.match(desktop["--tr-panel"], /^#[0-9a-f]{6}$/, "its ground is a colour");
    assert.equal(desktop.background, desktop["--tr-panel"], "its ground is the panel's token");
    assert.equal(desktop["border-top-color"], desktop["--tr-edge"], "its edge is the panel's token");
    assert.equal(desktop.color, desktop["--tr-ink"], "its ink is the panel's token");
    assert.ok(Object.keys(desktop).filter((key) => key.startsWith("--tr-")).length > 30, "every --tr-* ink is compared");
    for (const [key, value] of Object.entries(desktop)) assert.doesNotMatch(value, /<unset>|<none>/, `${key}: ${value}`);
    for (const [name, other] of seen.slice(1)) assert.deepEqual(other, desktop, `${name} against ${first}`);
  });
}

test("Grafito is a surface of its own (the theme reaches the panel), the same in every layout", () => {
  const light = surface(LAYOUTS["a desktop (docked)"], "light"), dark = surface(LAYOUTS["a desktop (docked)"], "dark");
  assert.notEqual(dark.background, light.background);
  assert.notEqual(dark.color, light.color);
});

test("the layouts' own rules place, size and round the transcript and never paint it (the scrim and the phone's grabber aside)", () => {
  const PAINT = /^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|box-shadow|outline(-color)?|fill|stroke|opacity|filter|backdrop-filter|mix-blend-mode|mask(-image)?|--tr-[\w-]+)$/;
  const layout = (condition) => /\b(min|max)-(width|height)\b|\bpointer\b/.test(condition);
  // The docked panel fades out as it closes (opacity 0, a desktop's): that is its going, not its tone.
  const closed = (selector) => /:not\(\[data-open\]\)$/.test(selector);
  const NOT_THE_SURFACE = new Set([".transcript-scrim", ".transcript-scrim[data-open]", ".transcript-grab::before"]);
  const found = [];
  for (const rule of RULES) {
    if (!rule.media.some(layout)) continue;
    const ours = rule.file === "features/conversation/transcript.css" || rule.selectors.some((selector) => /(\.transcript(?![\w-])|\.transcript-(?!entry)[\w-]+|#transcript\b|#messages\b|\.chat-|\.composer-|\.text-composer)/.test(selector));
    if (!ours || rule.selectors.every((selector) => NOT_THE_SURFACE.has(selector) || closed(selector))) continue;
    for (const decl of rule.decls) {
      if (!PAINT.test(decl.prop) || MOTION.has(decl.prop)) continue;
      // A border that only says its width (the sheet's top edge) paints nothing new: its colour stays the panel's.
      if (/^border(-(top|right|bottom|left))?-width$/.test(decl.prop)) continue;
      found.push(`${rule.file}: ${rule.selectors.join(", ")} { ${decl.prop}: ${decl.value} } @media ${rule.media.join(" / ")}`);
    }
  }
  assert.deepEqual(found, []);
});
