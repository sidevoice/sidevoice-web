const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* A field's error (V8 closed on C, Field.tsx): with Details, the compact danger Alert under the control, its Details' toggle at
 * the end of the sentence's first line. The toggle is the quiet link (DisclosureLink, decided 2026-12-03: what it opens changes
 * nothing), no button: no button's padding rule reaches it, and the field's rule sizes it to 24px (the line's ×'s size; no × there now) with no padding of its
 * own, over every rule of the link's that pads it. On a touch screen it takes a 44px tap. And nothing in the stylesheets still
 * reads the old look switch. */
const read = (file) => fs.readFileSync(__dirname + "/../" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("src/ui/styles/components.css");

/** `text` split at the commas outside parentheses and brackets. */
function split(text) {
  const parts = []; let depth = 0, part = "";
  for (const c of text) {
    if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth--;
    if (c === "," && !depth) { parts.push(part.trim()); part = ""; } else part += c;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}
const compare = (p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
/** A selector's specificity, as [ids, classes/attributes/pseudo-classes, types/pseudo-elements]. */
function specificity(selector) {
  let a = 0, b = 0, c = 0, i = 0;
  const name = () => { let n = ""; while (i < selector.length && /[\w-]/.test(selector[i])) n += selector[i++]; return n; };
  while (i < selector.length) {
    const ch = selector[i];
    if (" >+~*".includes(ch)) { i++; continue; }
    if (ch === "#") { i++; name(); a++; continue; }
    if (ch === ".") { i++; name(); b++; continue; }
    if (ch === "[") { while (i < selector.length && selector[i] !== "]") i++; i++; b++; continue; }
    if (ch === ":") {
      if (selector[i + 1] === ":") { i += 2; name(); c++; continue; }
      i++;
      const pseudo = name();
      let args = null;
      if (selector[i] === "(") {
        let depth = 1; const start = ++i;
        while (i < selector.length && depth) { if (selector[i] === "(") depth++; else if (selector[i] === ")") depth--; i++; }
        args = selector.slice(start, i - 1);
      }
      if (pseudo === "where") continue;
      if (["not", "is", "has"].includes(pseudo)) {
        const [x, y, z] = split(args).map(specificity).sort((p, q) => compare(q, p))[0];
        a += x; b += y; c += z;
      } else b++;
      continue;
    }
    name(); c++;
  }
  return [a, b, c];
}

/** The compound a selector styles: what follows its last combinator outside parentheses and brackets. */
function subject(selector) {
  let depth = 0, start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth--;
    else if (!depth && " >+~".includes(c)) start = i + 1;
  }
  return selector.slice(start);
}

/** Every rule of the sheet (inside at-rules too), in order: its selectors and its declarations. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m, order) => ({ selectors: split(m[1].trim()), body: m[2], order }));
const TOGGLE = ".ui-alert.ui-field-alert > .ui-alert-content > .ui-failure-details > .ui-disclosure-link";

test("the toggle is the quiet link, 24px tall with no padding of its own, over every rule that pads the link", () => {
  const toggle = rules.find((rule) => rule.selectors.includes(TOGGLE));
  assert.ok(toggle, "the toggle has its rule");
  assert.match(toggle.body, /min-height: 24px;/);
  assert.match(toggle.body, /padding: 0;/);
  // The rules that pad the link (their subject a .ui-disclosure-link), outside the toggle's own.
  const padding = rules.filter((rule) => rule !== toggle && /padding(-inline|-block)?(-start|-end)?:/.test(rule.body))
    .flatMap((rule) => rule.selectors.filter((selector) => /\.ui-disclosure-link(?![\w-])/.test(subject(selector))).map((selector) => ({ selector, order: rule.order })));
  assert.ok(padding.length, "the link's own padding rule is among them");
  for (const { selector, order } of padding) {
    const weight = compare(specificity(TOGGLE), specificity(selector));
    assert.ok(weight > 0 || (weight === 0 && toggle.order > order), `${selector} (${specificity(selector)}) would win over the toggle (${specificity(TOGGLE)})`);
  }
  // No button: no rule for a .ui-button reaches it.
  const alert = fs.readFileSync(__dirname + "/../src/ui/primitives/alert-frame.tsx", "utf8");
  assert.match(alert, /<DisclosureLink \{\.\.\.buttonProps\}>\{t\("ui\.details"\)\}<\/DisclosureLink>/);
});

test("on a touch screen the toggle takes a 44px tap (24px and 10px above and below), up and down only", () => {
  assert.match(css, /@media \(pointer: coarse\) \{ \.ui-disclosure-link::after \{ content: ""; position: absolute; inset: -10px 0; \} \}/);
  assert.match(rules.find((rule) => rule.selectors.includes(".ui-disclosure-link")).body, /position: relative;/);
});

test("nothing reads the old field-error look switch", () => {
  const sheets = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? sheets(`${dir}/${entry.name}`) : entry.name.endsWith(".css") ? [`${dir}/${entry.name}`] : []);
  for (const file of sheets(__dirname + "/../src")) {
    const text = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(text, /data-sv-field-error|ui-field-alert\[data-look/, file);
  }
});
