const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// A stylesheet, comments out and one space per run of whitespace.
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
/** The body of the rule whose whole selector is `selector`. */
const rule = (css, selector) => {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, head]) => head.trim() === selector);
  assert.ok(found, selector);
  return found[2];
};

test("a live state's colour is one token per meaning, in one place (ui/primitives/status.ts, the operator's rule)", () => {
  const tokens = read("ui/styles/tokens.css");
  const block = rule(tokens, ":root, [data-theme]");
  // Grey not connected, green connected or ready, amber (mostaza, with the warning's ink as its edge) needs the person, red errors only.
  assert.match(block, /--sv-status-connected: var\(--sv-positive\);/);
  assert.match(block, /--sv-status-disconnected: var\(--sv-state-offline\);/);
  assert.match(block, /--sv-status-attention: var\(--sv-state-attention\);/);
  assert.match(block, /--sv-status-attention-edge: var\(--sv-warning\);/);
  assert.match(block, /--sv-status-error: var\(--sv-danger\);/);
});

test("every status dot reads its meaning's token; the colours that were picked by hand are gone", () => {
  const ui = read("ui/styles/components.css");
  for (const [kind, token] of [["connected", "connected"], ["disconnected", "disconnected"], ["error", "error"], ["attention", "attention"]])
    assert.match(rule(ui, `.ui-dot[data-kind="${kind}"]`), new RegExp(`--dot-color: var\\(--sv-status-${token}\\)`), kind);
  // Attention's edge reaches 3:1 at every size.
  assert.match(rule(ui, '.ui-dot[data-kind="attention"]'), /--dot-edge: inset 0 0 0 1px var\(--sv-status-attention-edge\)/);
  for (const kind of ["positive", "warning", "danger", "current"]) assert.ok(!ui.includes(`.ui-dot[data-kind="${kind}"]`), kind);
  // The service card's dot and a conversation's card dot are the same green.
  assert.doesNotMatch(read("features/room/machines.css"), /\.host-status-dot \{[^}]*background/);
  // A card's dot is a StatusDot connected (T20: no colour of its own in room.css).
  assert.match(fs.readFileSync(__dirname + "/../src/features/call/ConversationAvatar.tsx", "utf8"), /if \(pop\) return "connected";/);
  assert.doesNotMatch(read("features/room/room.css"), /\.state-dot[^{]*\{[^}]*background/);
});

test("a badge is one line: its label gives way with an ellipsis, it never wraps (T4)", () => {
  const ui = read("ui/styles/components.css");
  assert.match(rule(ui, ".ui-badge-label"), /overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
  assert.match(rule(ui, ".ui-badge"), /max-width: var\(--badge-max, 100%\);/);
  assert.ok(!ui.includes(".ui-badge[data-wrap]"));
  for (const file of ["features/settings/host-agents.css", "features/settings/model-prepare.css", "features/room/machines.css", "features/settings/settings.css"])
    assert.doesNotMatch(read(file), /\.ui-badge[^{]*\{[^}]*white-space: normal/, file);
});
