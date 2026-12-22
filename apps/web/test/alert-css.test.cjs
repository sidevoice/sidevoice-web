const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The Alert in a narrow column (T8c; R2 §13, T28: the update notice was cramped on a phone, its action and its × beside the
 * words leaving them a sliver). Under a 480px column the action goes under the words, at their start edge; the × stays at the
 * end of the first line (T45: every alert has it, always). It follows the alert's own width (a container query), so a narrow
 * column on a desktop (a popover, a dialog on a phone) does the same. */
const read = (file) => fs.readFileSync(__dirname + "/../" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("src/ui/styles/components.css");
/** The body of the block opened by `head` (an at-rule's, nested rules and all). */
const block = (text, head) => {
  const at = text.indexOf(head);
  assert.notEqual(at, -1, `${head} is there`);
  let depth = 0, i = text.indexOf("{", at);
  const start = i + 1;
  for (; i < text.length; i++) { if (text[i] === "{") depth++; else if (text[i] === "}" && --depth === 0) break; }
  return text.slice(start, i);
};
const rule = (text, selector) => {
  const at = text.indexOf(selector + " {");
  assert.notEqual(at, -1, `${selector} has a rule`);
  return text.slice(at + selector.length + 2, text.indexOf("}", at));
};
// Under 480px of the alert: the query reads its content box, 28px narrower (14px padding each side).
const NARROW = "@container sv-alert (max-width: 451.98px)";

test("only an inline alert with an action is the container: a quiet one (sized by the chip it sits in) and one without an action never are", () => {
  assert.match(rule(css, '.ui-alert[data-placement="inline"][data-action]'), /^\s*container: sv-alert \/ inline-size;\s*$/);
  const containers = [...css.matchAll(/([^{}]+)\{[^{}]*container(-type)?:[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => s.includes("ui-alert"));
  assert.deepEqual(containers, ['.ui-alert[data-placement="inline"][data-action]']);
});

test("narrow: the action on a line of its own under the words, at their start, reaching under the ×; the × on the first line", () => {
  const narrow = block(css, NARROW);
  // The icon and the words on the first line, centred on that line alone (no action beside them any more).
  assert.match(rule(narrow, ".ui-alert[data-placement=\"inline\"][data-action] > .ui-alert-icon"), /--a-first: var\(--a-lh\); grid-area: 1 \/ 1;/);
  assert.match(rule(narrow, ".ui-alert[data-placement=\"inline\"][data-action] > .ui-alert-content"), /--a-first: var\(--a-lh\); grid-area: 1 \/ 2;/);
  // The end box gives way, so its action and its × are placed on their own.
  assert.match(rule(narrow, ".ui-alert[data-placement=\"inline\"][data-action] > .ui-alert-end"), /display: contents;/);
  const action = rule(narrow, ".ui-alert[data-placement=\"inline\"][data-action] > .ui-alert-end > .ui-alert-action");
  assert.match(action, /grid-area: 2 \/ 2 \/ auto \/ span 2;/, "under the words, across the words' column and the ×'s");
  assert.match(action, /justify-self: start;/, "at the words' start edge");
  assert.match(action, /margin-top: var\(--sv-space-2\);/, "a footer's distance under them");
  const dismiss = rule(narrow, ".ui-alert[data-placement=\"inline\"][data-action] > .ui-alert-end > .ui-alert-dismiss");
  assert.match(dismiss, /grid-area: 1 \/ 3;/, "the × stays at the end of the first line");
  assert.match(dismiss, /align-self: start; margin-block: calc\(\(var\(--a-lh\) - 24px\) \/ 2\);/, "centred on the first line (the xs ×, 24px), the row no taller than the line");
});

test("wide: the action and the × together at the end of the first line, as before", () => {
  assert.match(rule(css, ".ui-alert-end"), /display: flex; align-items: center; gap: var\(--sv-space-1\); height: var\(--a-first\);/);
  assert.match(rule(css, ".ui-alert[data-action]"), /--a-first: max\(var\(--a-lh\), var\(--sv-control-sm\)\);/);
});

test("decided (operator, 2026-12-03): the × stays on the first line, at its end, in a narrow column too; the option that put it under is gone", () => {
  assert.doesNotMatch(css, /alert-option-under/);
  assert.doesNotMatch(read(".storybook/catalogue.css"), /alert-option-under/);
  const stories = read("src/ui/primitives/Alert.stories.tsx");
  assert.doesNotMatch(stories, /alert-option-under|NarrowColumnOptions/);
});

test("no edge round an alert in either theme, and on a group's card no box at all", () => {
  assert.match(rule(css, ".ui-alert"), /border: 0;/);
  assert.doesNotMatch(rule(css, ".ui-alert"), /box-shadow/);
  assert.doesNotMatch(css, /\[data-theme="dark"\] \.ui-alert \{/);
  assert.match(rule(css, '.ui-group-card .ui-alert[data-placement="inline"]'), /padding: 0; border-radius: 0; background: none;/);
});

test("on touch the × stops at its action, whose words wrap in a narrow notice; the smaller corner is a dialog card's, not a page's", () => {
  assert.match(css, /\.ui-alert\[data-action\] \.ui-alert-dismiss::after \{ inset-inline-start: -4px; \}/);
  assert.match(rule(css, '.ui-alert[data-placement="quiet"] .ui-alert-dismiss::after'), /inset: -12px; inset-inline-start: -4px;/);
  assert.match(css, /> \.ui-alert-action > \.ui-button \{ max-width: 100%;[^}]*white-space: normal;/);
  assert.match(rule(css, '.ui-dialog[data-layout="dialog"] .ui-dialog-body .ui-alert[data-placement="inline"]'), /border-radius: var\(--sv-radius-md\);/);
});

test("forced colours keep an alert's box, a button's edge, the switch's sides and the chosen segment", () => {
  const at = css.lastIndexOf("@media (forced-colors: active)");
  const forced = css.slice(at);
  assert.match(forced, /\.ui-alert\[data-placement="inline"\] \{ border: 1px solid CanvasText; \}/);
  assert.match(forced, /\.ui-button:not\(\.ui-button--ghost, \.ui-button--link\) \{ border: 1px solid ButtonText; \}/);
  assert.match(forced, /\.ui-switch:disabled \.ui-switch-thumb \{ background: GrayText/);
  assert.match(forced, /\.ui-segmented-indicator[^{]*\{ forced-color-adjust: none; background: Highlight; \}/);
});
