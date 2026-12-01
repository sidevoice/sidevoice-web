const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The overlays' order (per-component §0, T12): a popover, a menu and a select's list on one level, a tooltip above them,
 * every one from a token in theme.css, never a literal. A tooltip on a menu's item used to be drawn under the menu (the
 * menu at 100, the select at 90, the tooltip at 70). */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("components/ui/ui.css");
const theme = read("styles/theme.css");
const rules = [...ui.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const zOf = (selector) => {
  const rule = rules.find((entry) => entry.selector === selector && /z-index:/.test(entry.body));
  assert.ok(rule, `${selector} sets its z-index`);
  return rule.body.match(/z-index: ([^;]+);/)[1].trim();
};
const token = (name) => Number(theme.match(new RegExp(`${name}: (\\d+);`))?.[1]);

test("every overlay takes its layer from a token", () => {
  assert.equal(zOf(".ui-popover"), "var(--sv-z-popover)");
  assert.equal(zOf(".ui-menu"), "var(--sv-z-popover)");
  assert.equal(zOf(".ui-select-content"), "var(--sv-z-popover)");
  assert.equal(zOf(".ui-tooltip"), "var(--sv-z-tooltip)");
});

test("a tooltip is drawn above a popover, a menu and a select's list, and a notification between them", () => {
  const popover = token("--sv-z-popover"), notification = token("--sv-z-notification"), tooltip = token("--sv-z-tooltip");
  for (const value of [popover, notification, tooltip]) assert.ok(Number.isInteger(value), "a number in theme.css");
  assert.ok(popover < notification && notification < tooltip, `${popover} < ${notification} < ${tooltip}`);
});
