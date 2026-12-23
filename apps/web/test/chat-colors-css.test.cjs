const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The chat's bubbles: one set of tokens, in the transcript and on the floating card's captions (the inks on them:
// styles/palette.test.ts; on the panel: transcript-css.test.cjs; what the card paints: captions-css.test.cjs).
const read = (path) => fs.readFileSync(__dirname + "/../src/" + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const theme = read("ui/styles/tokens.css");
test("the transcript's bubbles carry no old bubble tokens and no colours of their own", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/call-view.css");
  assert.doesNotMatch(theme + transcript + stage, /--sv-bubble-(agent|self)|--sv-chat-|--tr-(bubble|panel)/);
});

test("one look for the bubbles: the agent's in the page's white, the person's in the accent's soft fill (T40 B, decided), one edge and one shape, as tokens every theme declares, which the transcript and the card's captions read", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/stage-voice.css");
  // Tokens declared wherever a theme is set, so a light block in a dark page resolves its own; no scope picks among looks.
  assert.match(theme, /:root, \[data-theme\] \{ --sv-bubble-edge: transparent; --sv-bubble-radius: 16px; --sv-bubble-tuck: 6px; --sv-agent-bubble-bg: var\(--sv-bg\); --sv-agent-bubble-fg: var\(--sv-text\); --sv-person-bubble-bg: var\(--sv-accent-soft\); --sv-person-bubble-fg: var\(--sv-text\);/);
  assert.doesNotMatch(theme, /data-sv-person-bubble/);
  // The agent's words have no fill of their own; only the person's sent messages read the person's bubble.
  assert.match(transcript, /\.chat-bubble \{[^}]*background: var\(--bubble-fill, transparent\)/);
  assert.match(transcript, /\.message-group\[data-role="user"\] \.chat-bubble:not\(\.turn-pill, \[data-draft\]\) \{ --bubble-fill: var\(--sv-person-bubble-bg\);/);
  assert.doesNotMatch(transcript, /data-role="assistant"[^{]*\{[^}]*--sv-person-bubble/);
  // The card's captions the same: each speaker's fill and ink, the one edge, the corners tucked on the same side.
  assert.match(transcript, /border: 1px solid var\(--bubble-edge, var\(--sv-bubble-edge\)\); border-radius: var\(--sv-bubble-radius\);/);
  assert.match(stage, /\.vcap\.card \{ --vcap-fill: var\(--sv-agent-bubble-bg\); --vcap-ink: var\(--sv-agent-bubble-fg\); --vcap-edge: var\(--sv-bubble-edge\);[^}]*border-radius: var\(--sv-bubble-radius\) var\(--sv-bubble-radius\) var\(--sv-bubble-radius\) var\(--sv-bubble-tuck\);/);
  assert.match(stage, /\.vcap\.card\.person \{ --vcap-fill: var\(--sv-person-bubble-bg\); --vcap-ink: var\(--sv-person-bubble-fg\);[^}]*border-radius: var\(--sv-bubble-radius\) var\(--sv-bubble-radius\) var\(--sv-bubble-tuck\) var\(--sv-bubble-radius\);/);
});

