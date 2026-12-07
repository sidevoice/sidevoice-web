const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The chat's colours: the transcript's bubbles (white, the person's in the person's bubble) and the stage's sent card, and
// the transcript's time and marks on them.
const read = (path) => fs.readFileSync(__dirname + "/../src/" + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const theme = read("ui/styles/tokens.css");
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("the transcript's bubbles are the stage cards' white, with no old bubble tokens", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/call-view.css");
  assert.doesNotMatch(theme + transcript + stage, /--sv-bubble-(agent|self)|--sv-chat-/);
  // The transcript's messages, the person's as the agent's, are the stage's cards in a bubble's shape (T40): white.
  assert.match(transcript, /--tr-bubble: #fff;/);
});

test("the person's bubble (T40 B, decided): the accent's soft fill as tokens every theme declares, which the transcript's person messages and the stage's sent card read", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/stage-voice.css");
  // Tokens declared wherever a theme is set, so a light block in a dark page resolves its own; no scope picks among looks.
  assert.match(theme, /:root, \[data-theme\] \{ --sv-person-bubble-bg: var\(--sv-accent-soft\); --sv-person-bubble-fg: var\(--sv-text\);/);
  assert.doesNotMatch(theme, /data-sv-person-bubble/);
  // The transcript's bubble keeps its own white for the agent; only the person's sent messages read the person's bubble.
  assert.match(transcript, /\.chat-bubble \{[^}]*background: var\(--bubble-fill, var\(--tr-bubble\)\)/);
  assert.match(transcript, /\.message-group\[data-role="user"\] \.chat-bubble:not\(\.turn-pill, \[data-draft\]\) \{ --bubble-fill: var\(--sv-person-bubble-bg\);/);
  assert.doesNotMatch(transcript, /data-role="assistant"[^{]*\{[^}]*--sv-person-bubble/);
  // The stage's sent card the same.
  assert.match(stage, /\.vcap\.card\.person\.sent \{ --vcap-fill: var\(--sv-person-bubble-bg\);/);
});

test("the transcript's time and marks are AA on its bubbles and its panel, in both themes", () => {
  const transcript = read("features/conversation/transcript.css");
  const block = (selector) => { const at = transcript.indexOf(selector + " {"); return transcript.slice(at, transcript.indexOf("}", at)); };
  const light = block(".transcript"), dark = block(`[data-theme="dark"] .transcript, .transcript[data-theme="dark"]`);
  const token = (body, name) => body.match(new RegExp(`${name}: (#[0-9a-f]{6})`, "i"))?.[1];
  for (const [theme, body] of [["light", light], ["dark", dark]]) {
    const time = token(body, "--tr-time");
    assert.ok(time, `${theme} names its own time ink`);
    for (const ground of ["--tr-bubble", "--tr-never-bg", "--tr-opened-bg", "--tr-panel"]) {
      const bg = token(body, ground) ?? (ground === "--tr-bubble" && theme === "light" ? "#ffffff" : undefined);
      if (!bg) continue;
      assert.ok(ratio(time, bg) >= 4.5, `${theme}: time ${time} on ${ground} ${bg}: ${ratio(time, bg).toFixed(2)}`);
    }
  }
});
