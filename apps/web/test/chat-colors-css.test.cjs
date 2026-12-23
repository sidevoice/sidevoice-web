const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The chat's bubble (conversation/Bubble.tsx, bubble.css): one element and one set of tokens, for the transcript's messages, the person's
// open turn and the floating card's captions (the inks on them: styles/palette.test.ts; on the panel: transcript-css.test.cjs).
const read = (path) => fs.readFileSync(__dirname + "/../src/" + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const theme = read("ui/styles/tokens.css");
test("the transcript's bubbles carry no old bubble tokens and no colours of their own", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/call-view.css");
  assert.doesNotMatch(theme + transcript + stage, /--sv-bubble-(agent|self)|--sv-chat-|--tr-(bubble|panel)/);
});

test("one look for the bubbles: the agent's in the page's white, the person's in the accent's soft fill (T40 B, decided), one edge and one shape, as tokens every theme declares, which the one bubble reads", () => {
  const bubble = read("features/conversation/bubble.css");
  // Tokens declared wherever a theme is set, so a light block in a dark page resolves its own; no scope picks among looks.
  assert.match(theme, /:root, \[data-theme\] \{ --sv-bubble-edge: transparent; --sv-bubble-radius: 16px; --sv-bubble-tuck: 6px; --sv-agent-bubble-bg: var\(--sv-bg\); --sv-agent-bubble-fg: var\(--sv-text\); --sv-person-bubble-bg: var\(--sv-accent-soft\); --sv-person-bubble-fg: var\(--sv-text\);/);
  assert.doesNotMatch(theme, /data-sv-person-bubble/);
  assert.match(bubble, /\.chat-bubble \{[^}]*border: 1px solid var\(--bubble-edge, var\(--sv-bubble-edge\)\); border-radius: var\(--sv-bubble-radius\); background: var\(--bubble-fill, transparent\); color: var\(--bubble-ink, var\(--sv-agent-bubble-fg\)\);/);
  // Each speaker's fill, its foot's corner tucked on their side; what is not sent yet has no fill of the person's.
  assert.match(bubble, /\.chat-bubble\[data-role="assistant"\] \{ --bubble-fill: var\(--sv-agent-bubble-bg\); border-bottom-left-radius: var\(--sv-bubble-tuck\); \}/);
  assert.match(bubble, /\.chat-bubble\[data-role="user"\] \{ border-bottom-right-radius: var\(--sv-bubble-tuck\); \}/);
  assert.match(bubble, /\.chat-bubble\[data-role="user"\]:not\(\[data-draft\]\) \{ --bubble-fill: var\(--sv-person-bubble-bg\); --bubble-ink: var\(--sv-person-bubble-fg\);/);
});

test("the bubble is drawn once: no place that holds one paints its fill, ink, edge or corners, or draws a box of its own", () => {
  for (const file of ["features/conversation/transcript.css", "features/conversation/turn-pill.css", "features/call/stage-voice.css", "features/call/call-view.css", "call-controls/call-card.css"]) {
    const text = read(file);
    assert.doesNotMatch(text, /--sv-(agent|person)-bubble|--sv-bubble-(radius|tuck)|--bubble-(fill|ink):/, file);
    assert.doesNotMatch(text, /--vcap-(fill|ink|edge)|--turn-(fill|ink|edge)/, file);
  }
});

