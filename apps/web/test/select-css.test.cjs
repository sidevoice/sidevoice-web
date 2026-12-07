const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The searchable Select's field (ui/primitives/Select.tsx SearchSelect) lies over the box's face: what is typed in it is
 * seen only while the list is open. A pick closes the box in the same commit that starts the value's change
 * (Select.test.tsx checks that order), so the typing is gone in the frame the change starts and is never read over the new
 * value (T38). jsdom reads no stylesheet, so the half that hides it is held here. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const sheets = ["ui/styles/components.css", "ui/styles/base.css", "ui/styles/tokens.css"].map(read);
const rules = sheets.flatMap((css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, head, body]) => ({ head: head.trim(), body })));

test("the field over a searchable Select's face is unseen unless the box is open", () => {
  const base = rules.find((rule) => rule.head === ".ui-select-input");
  assert.ok(base, ".ui-select-input");
  assert.match(base.body, /(^|;) ?opacity: 0;/);
  // Whatever shows it again names the open box.
  const shown = rules.filter((rule) => /\.ui-select-input\b/.test(rule.head) && /(^|;) ?opacity: (?!0;)/.test(rule.body));
  assert.ok(shown.length > 0, "a rule shows the field while open");
  for (const rule of shown) for (const selector of rule.head.split(",")) {
    if (/\.ui-select-input\b/.test(selector)) assert.match(selector, /\.ui-select\[data-search\]\[data-state="open"\]/, selector);
  }
  // No transition lets the typing linger once the box closes.
  for (const rule of rules.filter((rule) => /\.ui-select-input\b/.test(rule.head))) assert.doesNotMatch(rule.body, /transition/, rule.head);
});
