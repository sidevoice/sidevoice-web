const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The chat's colours: the person's bubble, in the transcript and on the stage's sent card (the inks on it:
// styles/palette.test.ts; on the panel: transcript-css.test.cjs).
const read = (path) => fs.readFileSync(__dirname + "/../src/" + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const theme = read("ui/styles/tokens.css");
test("the transcript's bubbles carry no old bubble tokens and no colours of their own", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/call-view.css");
  assert.doesNotMatch(theme + transcript + stage, /--sv-bubble-(agent|self)|--sv-chat-|--tr-(bubble|panel)/);
});

test("the person's bubble (T40 B, decided): the accent's soft fill as tokens every theme declares, which the transcript's person messages and the stage's sent card read", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/stage-voice.css");
  // Tokens declared wherever a theme is set, so a light block in a dark page resolves its own; no scope picks among looks.
  assert.match(theme, /:root, \[data-theme\] \{ --sv-person-bubble-bg: var\(--sv-accent-soft\); --sv-person-bubble-fg: var\(--sv-text\);/);
  assert.doesNotMatch(theme, /data-sv-person-bubble/);
  // The agent's words have no fill of their own; only the person's sent messages read the person's bubble.
  assert.match(transcript, /\.chat-bubble \{[^}]*background: var\(--bubble-fill, transparent\)/);
  assert.match(transcript, /\.message-group\[data-role="user"\] \.chat-bubble:not\(\.turn-pill, \[data-draft\]\) \{ --bubble-fill: var\(--sv-person-bubble-bg\);/);
  assert.doesNotMatch(transcript, /data-role="assistant"[^{]*\{[^}]*--sv-person-bubble/);
  // The stage's sent card the same.
  assert.match(stage, /\.vcap\.card\.person\.sent \{ --vcap-fill: var\(--sv-person-bubble-bg\);/);
});

