const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* Two pieces of Settings drawn by their stylesheets (T31, T32): an agent's row in a narrow list, and the desktop nav's
 * indicator — its mark, and the glide that moves its edges one by one. */

// A stylesheet, comments out and one space per run of whitespace.
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
/** The bodies of every rule whose whole selector is `selector`, inside `css` (a stylesheet, or the inside of an at-rule), as one. */
const rule = (css, selector) => {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.trim() === selector);
  assert.ok(found.length, selector);
  return found.map((match) => match[2]).join(" ");
};
/** The inside of the at-rule whose prelude is `prelude`. */
const block = (css, prelude) => {
  const start = css.indexOf(prelude + " {");
  assert.ok(start >= 0, prelude);
  let depth = 0, i = start + prelude.length + 1;
  const from = i + 1;
  for (; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}" && --depth === 0) break;
  }
  return css.slice(from, i);
};

test("an agent's row in a narrow list: the list's width decides (a container), the actions a row of their own at the words' edge", () => {
  const css = read("features/settings/host-agents.css");
  assert.match(rule(css, ".host-agent-rows"), /container: host-agent-rows \/ inline-size;/);
  // No window width decides it any more: a desktop window 800px wide leaves the list some 450.
  assert.doesNotMatch(css, /@media \(max-width: 550px\)/);
  const narrow = block(css, "@container host-agent-rows (max-width: 560px)");
  // The mark's column, then the words'; the actions in the words' column, starting at its edge, wrapping whole.
  assert.match(rule(narrow, ".host-agent-main"), /display: grid; grid-template-columns: var\(--host-agent-mark\) minmax\(0, 1fr\);/);
  assert.match(rule(css, ".host-agent-icon"), /width: var\(--host-agent-mark\); height: var\(--host-agent-mark\);/);
  const actions = rule(narrow, ".host-agent-actions");
  assert.match(actions, /grid-column: 2;/);
  assert.match(actions, /flex-wrap: wrap; justify-content: flex-start;/);
  assert.doesNotMatch(actions, /flex: 1 1 100%|width: 100%/, "no full-width buttons: that is a phone dialog's footer");
  assert.match(rule(narrow, ".host-agent-actions:empty"), /display: none;/);
  // Drawn in the markup's order on every width (the main action first there, T42), so seen in the order they are tabbed
  // in: nothing reorders them, and the catalogue's old comparison is gone.
  assert.doesNotMatch(css, /[\s;{]order:/);
  assert.doesNotMatch(css, /(row|column)-reverse|wrap-reverse/);
  assert.doesNotMatch(css, /data-host-agent-actions|host-agent-primary-action/);
  // The status line's words leave their (i) its room; the readiness chip goes under them, whole, when it does not fit.
  assert.match(rule(narrow, ".host-agent-status-line"), /flex-wrap: wrap;/);
  assert.match(rule(narrow, ".host-agent-status:not(:last-child)"), /max-width: calc\(100% - var\(--sv-control-sm\) - var\(--sv-space-1\)\);/);
  // The name and the line under it wrap between words, never cut; the badge keeps its own rule (one line, T4).
  assert.match(rule(narrow, ".host-agent-name"), /white-space: normal;/);
  assert.match(rule(narrow, ".host-agent-status"), /white-space: normal;/);
  assert.doesNotMatch(narrow, /host-agent-state[^{]*\{[^}]*(white-space|overflow)/);
  // The title is a wrapping line: the badge drops under the name whole before it is ever cut.
  assert.match(rule(css, ".host-agent-title"), /flex-wrap: wrap;/);
  // The mark centred on the first line, whatever follows it.
  assert.match(rule(narrow, ".host-agent-copy"), /padding-block-start: max\(0px, calc\(\(var\(--host-agent-mark\) - 1\.375rem \* var\(--sv-line-k, 1\)\) \/ 2\)\);/);
  // What opens under the row keeps the row's inset.
  assert.match(rule(narrow, ".host-agent-failure, .host-agent-panel"), /margin-inline: var\(--sv-space-4\);/);
});

test("the nav's mark (decided: A, 70%, 4px inside): a capsule rounded at both ends, centred, 70% of the pill (never its full height), 4px in from its edge", () => {
  const css = read("ui/styles/components.css");
  const mark = rule(css, ".ui-nav-indicator::before");
  assert.match(mark, /height: 70%;/);
  assert.match(mark, /top: 50%;.*translate: 0 -50%;/);
  assert.match(mark, /border-radius: var\(--sv-radius-pill\);/);
  assert.match(mark, /inset-inline-start: 4px;/);
  assert.doesNotMatch(mark, /height: \d+px/);
  // The pill is the selected fill; the comparison's other shapes and knobs are gone.
  assert.match(rule(css, ".ui-nav-indicator"), /background: var\(--sv-selected\);/);
  assert.doesNotMatch(css + read("features/highlights/highlights.css"), /data-nav-indicator|--ui-nav-mark/);
});

test("the nav's indicator glides its edges one by one where they can be animated, and jumps under reduced motion or still", () => {
  const css = read("ui/styles/components.css");
  for (const edge of ["l", "r", "t", "b"])
    assert.match(css, new RegExp(`@property --ind-${edge} \\{ syntax: "<length>"; inherits: false; initial-value: 0px; \\}`));
  const shape = rule(css, ".ui-nav[data-indicator-edges] > .ui-nav-indicator");
  assert.match(shape, /height: calc\(var\(--ind-b\) - var\(--ind-t\)\); translate: var\(--ind-l\) var\(--ind-t\);/);
  const glide = rule(css, ".ui-nav[data-indicator-ready][data-indicator-edges] > .ui-nav-indicator");
  assert.match(glide, /transition-property: --ind-l, --ind-r, --ind-t, --ind-b;/);
  assert.match(glide, /var\(--ind-dur, var\(--sv-spring-snappy-dur\)\)/);
  assert.match(glide, /transition-delay: calc\(var\(--ind-lag-l, 0ms\)/);
  // The spring and its fallback curve are the shared rule's, as Tabs' and Segmented's.
  assert.doesNotMatch(glide, /transition-timing-function/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ :is\(\.ui-tabs-indicator, \.ui-segmented-indicator, \.ui-nav-indicator\) \{ transition: none !important; \} \}/);
  assert.match(css, /:root\[data-motion="still"\] :is\(\.ui-tabs-indicator, \.ui-segmented-indicator, \.ui-nav-indicator\) \{ transition: none !important; \}/);
});
