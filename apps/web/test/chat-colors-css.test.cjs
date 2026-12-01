const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The chat's colours (ui/styles/tokens.css --sv-chat-*), in each theme as the page resolves it, and the two bubbles
// that read them: the transcript's and the stage's person bubble.
const read = (path) => fs.readFileSync(__dirname + "/../src/" + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const theme = read("ui/styles/tokens.css");
const rules = [...theme.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selector: selector.trim(),
  tokens: Object.fromEntries([...body.matchAll(/(--sv-chat-[a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])),
}));

/** The chat's tokens in `mode` ("light" | "dark"), applied in the order the cascade would. */
function resolve(mode) {
  const steps = [
    (s) => s.includes(":root") && s.includes('[data-theme="light"]'),
    // The dark block (it also names the elements a light palette option sits on in a dark page: ui/styles/tokens.css data-sv-palette).
    (s) => mode === "dark" && (s === '[data-theme="dark"]' || s.startsWith('[data-theme="dark"], ')),
  ];
  return Object.assign({}, ...steps.flatMap((step) => rules.filter((rule) => step(rule.selector)).map((rule) => rule.tokens)));
}

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const mode of ["light", "dark"]) {
  test(`chat colours, ${mode}: every text 4.5:1 and more on its bubble`, () => {
    const tokens = resolve(mode);
    for (const role of ["agent", "person"]) {
      const bg = tokens[`--sv-chat-${role}-bg`];
      assert.match(bg ?? "", /^#[0-9a-f]{6}$/i, `${role} fill`);
      for (const ink of ["fg", "subtle"]) {
        const value = tokens[`--sv-chat-${role}-${ink}`];
        assert.ok(ratio(value, bg) >= 4.5, `${role} ${ink} ${value} on ${bg}: ${ratio(value, bg).toFixed(2)}`);
      }
    }
    // What sits on a filled bubble: a failure in words, 4.5:1; the marks, 3:1 (WCAG 1.4.11).
    const bg = tokens["--sv-chat-person-bg"];
    assert.ok(ratio(tokens["--sv-chat-person-danger"], bg) >= 4.5);
    for (const mark of ["mark", "quiet"]) assert.ok(ratio(tokens[`--sv-chat-person-${mark}`], bg) >= 3, mark);
  });
}

test("the decided palette: the agent a white card (soft cards, 2026-10-14), the person the brand's lila with white text", () => {
  assert.equal(resolve("light")["--sv-chat-agent-bg"], "#ffffff");
  assert.equal(resolve("light")["--sv-chat-person-bg"], "#4a2f6b");
  assert.equal(resolve("dark")["--sv-chat-agent-bg"], "#212125");
  assert.equal(resolve("dark")["--sv-chat-person-bg"], "#46366a");
  assert.equal(resolve("dark")["--sv-chat-person-fg"], "#ffffff");
});

test("the person's bubble on the stage is one rule on the chat's tokens; the transcript's are the stage cards' white", () => {
  const transcript = read("features/conversation/transcript.css");
  const shared = transcript.slice(transcript.indexOf(".person-bubble {"));
  const body = shared.slice(0, shared.indexOf("}"));
  assert.match(body, /background: var\(--sv-chat-person-bg\)/);
  assert.match(body, /--sv-text: var\(--sv-chat-person-fg\)/);
  assert.match(body, /--sv-text-subtle: var\(--sv-chat-person-subtle\)/);
  // The stage draws its shape only: no fill or text colour of its own to drift from the transcript's.
  const stage = read("features/call/call-view.css");
  const bubble = stage.slice(stage.indexOf(".person-bubble {"), stage.indexOf("}", stage.indexOf(".person-bubble {")));
  assert.doesNotMatch(bubble, /background|(^|[^-])color:/);
  assert.doesNotMatch(theme + transcript + stage, /--sv-bubble-(agent|self)/);
  // The transcript's messages, the person's as the agent's, are the stage's cards in a bubble's shape (T40): white.
  assert.doesNotMatch(transcript, /\.chat-bubble\[data-role="user"\][^{]*\{[^}]*--sv-chat-person-bg/);
  assert.match(transcript, /--tr-bubble: #fff;/);
});

test("the person's bubble options (T40): white by default; the soft fill and the palette's person fill are scoped tokens the transcript and the stage read, falling back to white", () => {
  const transcript = read("features/conversation/transcript.css");
  const stage = read("features/call/stage-voice.css");
  // The options are tokens under data-sv-person-bubble (nearest scope wins, declared again on a themed block), and "white" unsets them.
  for (const look of ["white", "soft", "fill"]) assert.match(theme, new RegExp(`\\[data-sv-person-bubble="${look}"\\], \\[data-sv-person-bubble="${look}"\\] \\[data-theme\\] \\{`));
  assert.match(theme, /\[data-sv-person-bubble="white"\][^{]*\{ --sv-person-bubble-bg: initial;/);
  assert.match(theme, /\[data-sv-person-bubble="fill"\][^{]*\{ --sv-person-bubble-bg: var\(--sv-chat-person-bg\); --sv-person-bubble-fg: var\(--sv-chat-person-fg\);/);
  // The transcript's bubble falls back to its own white; only the person's sent messages read the option.
  assert.match(transcript, /\.chat-bubble \{[^}]*background: var\(--bubble-fill, var\(--tr-bubble\)\)/);
  assert.match(transcript, /\.message-group\[data-role="user"\] \.chat-bubble:not\(\.turn-pill, \[data-draft\]\) \{ --bubble-fill: var\(--sv-person-bubble-bg\);/);
  assert.doesNotMatch(transcript, /data-role="assistant"[^{]*\{[^}]*--sv-person-bubble/);
  // The stage's sent card the same, over the card's own (themed) white.
  assert.match(stage, /\.vcap\.card\.person\.sent \{ --vcap-fill: var\(--sv-person-bubble-bg, var\(--vcap-card-fill\)\);/);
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
