const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The overlays' order (per-component §0, T12): a popover, a menu and a select's list on one level, a tooltip above them,
 * every one from a token in ui/styles/tokens.css, never a literal. A tooltip on a menu's item used to be drawn under the menu (the
 * menu at 100, the select at 90, the tooltip at 70). */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const ui = read("ui/styles/components.css");
const theme = read("ui/styles/tokens.css");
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
  // The Notification (V1) on its own token, between them.
  assert.equal(zOf(".ui-notification"), "var(--sv-z-notification)");
});

test("a tooltip is drawn above a popover, a menu and a select's list, and a notification between them", () => {
  const popover = token("--sv-z-popover"), notification = token("--sv-z-notification"), tooltip = token("--sv-z-tooltip");
  for (const value of [popover, notification, tooltip]) assert.ok(Number.isInteger(value), "a number in ui/styles/tokens.css");
  assert.ok(popover < notification && notification < tooltip, `${popover} < ${notification} < ${tooltip}`);
});

test("nothing in any stylesheet takes an overlay's layer by a literal: from 50 up it is a token", () => {
  const path = require("node:path");
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith(".css")) {
        const text = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        for (const [, value] of text.matchAll(/z-index:\s*(-?\d+)/g)) if (Number(value) >= 50) offenders.push(`${path.relative(__dirname + "/../src", file)}: z-index ${value}`);
      }
    }
  };
  walk(__dirname + "/../src");
  assert.deepEqual(offenders, [], "use --sv-z-popover, --sv-z-notification or --sv-z-tooltip");
});
