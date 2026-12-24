const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The captions' two plain looks (stage-voice.css). The room's stage writes on the page (decided 2026-12-22: `.stage-captions`): no box, its
 * words AA on the page in both themes, the ones to come included. The desktop card stands over whatever is on the screen, so its words
 * are in the transcript's bubbles (conversation/bubble.css paints them, nothing here does); its avatar lays them as the lower third (decided 2026-12-03,
 * 2026-12-04 for the card: `.stage-voice[data-look="lower-third"]`). No other look is left. The dock's captions button stands alone (no
 * caret beside it). */

const raw = fs.readFileSync(__dirname + "/../src/features/call/stage-voice.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const css = raw.replace(/\s+/g, " ");
/** Every rule with its selector, its body and the @media it sits in (one level, as the sheet has). */
function rules(text) {
  const found = [];
  let i = 0;
  const read = (media) => {
    let prelude = "";
    while (i < text.length) {
      const c = text[i++];
      if (c === "{") {
        const head = prelude.trim(); prelude = "";
        if (head.startsWith("@media") || head.startsWith("@supports")) { read(head); continue; }
        let depth = 1, body = "";
        while (i < text.length && depth) { const d = text[i++]; if (d === "{") depth++; else if (d === "}") depth--; if (depth) body += d; }
        found.push({ selector: head, body, media });
      } else if (c === "}") return;
      else prelude += c;
    }
  };
  read(null);
  return found;
}
const all = rules(css);
const lower = all.filter((rule) => /data-look/.test(rule.selector));
const page = all.filter((rule) => /\.stage-captions/.test(rule.selector));
const LT = '.stage-voice[data-look="lower-third"]';
const declared = (selector, property) => lower.find((rule) => rule.selector === selector && !rule.media)?.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim();

test("the lower third is the only look the voice layer names, and every rule of it is that layer's", () => {
  assert.ok(lower.length > 0);
  for (const rule of lower) for (const part of rule.selector.split(/,(?![^(]*\))/)) {
    assert.ok(part.trim().startsWith(LT), `${part}: not the lower third on the stage's voice layer`);
  }
  assert.ok(!/docked-voice[^{]*data-look/.test(css), "the lower third's paint is the stage layer's, not a copy for the docked cards");
  for (const gone of ["split", "karaoke", "minimal", "bubble"]) assert.ok(!css.includes(`[data-look="${gone}"]`), `${gone} is left`);
  for (const gone of ["vcap-speaker", "data-sv-captions", "lit-above"]) assert.ok(!css.includes(gone), `${gone} is left`);
});

test("the lower third's rules come after every card rule they tie with, two lines a page", () => {
  const measures = css.indexOf(`${LT} > .vcap {`);
  for (const earlier of [".vcap.chat-bubble {", ".vcap .paged-text {", ".docked-voice > .vcap {"]) {
    assert.ok(css.includes(earlier), earlier);
    assert.ok(css.indexOf(earlier) < measures, `${earlier} after the lower third's measures`);
  }
  // As many lines a page, and for what was sent, as the cards say (StageCaptions replyLines); no line peeks over two.
  const plain = (selector) => all.find((rule) => rule.selector === selector && !rule.media).body;
  assert.match(plain(".vcap .paged-text"), /height: calc\(var\(--paged-lines, 3\) \* var\(--lh\) \+ var\(--peek\)\)/);
  assert.match(plain(".vcap-said"), /-webkit-line-clamp: var\(--vcap-lines, 3\)/);
  assert.equal(declared(`${LT} > .vcap .paged-text`, "--paged-peek"), "0px");
});

test("what moves is the cards' own pop and lift (never a hover, nothing of its own), reduced motion's fade kept", () => {
  for (const rule of [...lower, ...page]) {
    assert.ok(!/:hover/.test(rule.selector), rule.selector);
    assert.ok(!/(^|[\s;])(animation|transition)\s*:/.test(rule.body), `${rule.selector} sets its own motion`);
  }
  assert.ok(all.some((rule) => rule.media === "@media (prefers-reduced-motion: reduce)" && /\.vcap\[data-leaving\]/.test(rule.selector) && /vcap-fade/.test(rule.body)));
});

test("the dock's captions button stands alone: no caret, no split control, no phone budget for one", () => {
  const dock = fs.readFileSync(__dirname + "/../src/features/call/call-view.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  assert.ok(!/captions-(control|caret|chevron|panel)/.test(dock));
  assert.match(dock, /\.call-bar \{ --sv-call-button: clamp\(40px, calc\(\(100vw - 96px\) \/ 6\), 56px\); \}/);
});

/* Contrast, WCAG 2. */
const hex = (h) => [1, 3, 5].map((at) => parseInt(h.slice(at, at + 2), 16));
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** A theme's colour in tokens.css, as [r, g, b]. */
const tokens = fs.readFileSync(__dirname + "/../src/ui/styles/tokens.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const darkAt = tokens.indexOf('[data-theme="dark"] {');
const THEMES = { light: tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), darkAt), dark: tokens.slice(darkAt) };
const colour = (theme, name) => hex(THEMES[theme].match(new RegExp(`${name}: (#[0-9a-f]{6})\\b`))[1]);

test("in a box, what is said is the transcript's bubble (chat-colors-css), painted once: no look repaints it, and no colour here but its shadow's", () => {
  // (the announcer's rule is a screen reader's text, which draws nothing)
  for (const rule of all.filter((one) => one.selector !== "[data-turn-announcer]")) {
    assert.doesNotMatch(rule.body.replace(/box-shadow:[^;]+;/, ""), /#[0-9a-f]{3,8}\b|rgba?\(/i, rule.selector);
    assert.doesNotMatch(rule.body, /--bubble-(fill|ink|edge):|(^|[\s;])(border|border-radius|border-color|padding):/, rule.selector);
    if (/(^|[\s;])background(-color)?:/.test(rule.body)) assert.equal(rule.selector, ".vcap .lit-words", "only the lit words, over the quiet ones, in the bubble's own fill");
  }
});

test("the words not said yet are AA on the agent's bubble, in both themes (the said ones and the person's: styles/palette.test.ts)", () => {
  // The transcript's quiet ink, the same everywhere: by its colour, never faded.
  assert.match(all.find((rule) => rule.selector === ".vcap .lit-base").body, /^ ?color: var\(--sv-text-subtle\); ?$/);
  assert.equal(all.filter((rule) => /lit-base/.test(rule.selector)).length, 1);
  for (const theme of ["light", "dark"]) assert.ok(ratio(colour(theme, "--sv-text-subtle"), colour(theme, "--sv-bg")) >= 4.5, theme);
});

test("the desktop card's avatar wears the lower third as it is: its column is the stage's layer, sized to what it holds", () => {
  const card = fs.readFileSync(__dirname + "/../src/call-controls/call-card.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  // Nothing of the lower third's paint is repeated on the card (one source: stage-voice.css).
  for (const own of ["--bubble-fill", "--bubble-ink", "--bubble-edge", "lit-base", "-webkit-line-clamp"]) assert.ok(!card.includes(own), own + " repainted on the card");
  // The column keeps its content's width (the person's pill alone is centred on the creature wherever it fits); only the box takes the
  // column's widest.
  assert.match(card, /\.avatar-voice \{[^}]*width: max-content/);
  assert.ok(!/\.avatar-voice\.stage-voice\[data-look="lower-third"\] \{[^}]*width:/.test(card), "the lower third's column has a width of its own");
  assert.match(card, /\.avatar-voice\.stage-voice\[data-look="lower-third"\] > \.vcap\.agent \{ width: min\(var\(--avatar-col\)/);
});

/* The room's stage. */
const onPage = (selector, property) => page.filter((rule) => rule.selector.split(", ").includes(selector)).map((rule) => rule.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim()).find(Boolean);

test("on the page there is no box: no fill, edge, shadow or corner; the row keeps two lines' height whatever it holds, and no word leaves it", () => {
  // What is drawn there is no Bubble (StageCaptions look="page"), and nothing here gives it one.
  for (const rule of page) assert.doesNotMatch(rule.body, /(^|[\s;])(background|border|border-radius|box-shadow|padding):/, rule.selector);
  const words = ".stage-captions > .vcap";
  for (const [property, value] of [["width", "min(24.3em, 100%)"], ["overflow-wrap", "anywhere"]]) assert.equal(onPage(words, property), value, property);
  assert.equal(onPage(`${words}.person`, "max-width"), "min(24.3em, 100%)");
  assert.equal(onPage(".stage-captions", "height"), "calc(2 * var(--lhA))");
  assert.equal(onPage(".stage-captions", "flex"), "none");
  // One size that follows the stage, in the design system's tokens; never under a readable one; the person's size multiplies it, and its
  // lines are on whole pixels.
  assert.equal(onPage(".stage-captions", "--fsA"), "calc(clamp(var(--sv-call-words-min), var(--sv-call-words) * min(100cqw / 680, 100cqh / 660), var(--sv-call-words-max)) * var(--captions-scale, 1))");
  assert.equal(onPage(".stage-captions", "--lhA"), "round(var(--fsA) * var(--sv-call-words-line), 1px)");
  assert.equal(onPage(".stage-captions", "--fsP"), "var(--fsA)");
});

test("docked over the desktop, the words are the page's own: one rule for both, their face, weight and ink", () => {
  const both = (who) => all.find((rule) => rule.selector === `.stage-captions > .vcap${who}, .docked-voice > .vcap${who}`)?.body;
  assert.match(both(""), /font-family: var\(--sv-font-display\); font-weight: var\(--sv-weight-medium\); letter-spacing:/);
  assert.match(both(".person"), /color: var\(--sv-accent-text\); font-weight: var\(--sv-weight-display-strong\);/);
  // On the person's bubble their ink is AA too.
  assert.match(tokens, /--sv-person-bubble-bg: var\(--sv-accent-soft\);/);
});

test("on the page the words are in the display face, bundled with its licence: 500 the agent's, 700 the person's", () => {
  assert.equal(onPage(".stage-captions > .vcap", "font-family"), "var(--sv-font-display)");
  assert.equal(onPage(".stage-captions > .vcap", "font-weight"), "var(--sv-weight-medium)");
  assert.equal(onPage(".stage-captions > .vcap.person", "font-weight"), "var(--sv-weight-display-strong)");
  // After it, the faces of every other script.
  assert.match(tokens, /--sv-font-display: "DM Sans", var\(--sv-font-sans\);/);
  const faces = fs.readFileSync(__dirname + "/../src/styles/fonts.css", "utf8").match(/@font-face \{[^}]*"DM Sans"[^}]*\}/g);
  assert.equal(faces.length, 2, "Latin and Latin Extended");
  for (const face of faces) {
    assert.match(face, /font-display: swap;/);
    const file = face.match(/url\("\/voice\/fonts\/([^"]+)"\)/)[1];
    assert.ok(fs.existsSync(`${__dirname}/../public/fonts/${file}`), file);
  }
  assert.ok(fs.existsSync(`${__dirname}/../public/fonts/DMSans-OFL.txt`));
});

test("on the page every word is AA in both themes: said, still to come, the person's", () => {
  assert.equal(onPage(".stage-captions > .vcap", "color"), "var(--sv-text)");
  assert.equal(onPage(".stage-captions > .vcap.person", "color"), "var(--sv-accent-text)");
  for (const theme of ["light", "dark"]) {
    const on = (ink, ground) => ratio(colour(theme, ink), colour(theme, ground));
    for (const ink of ["--sv-text", "--sv-text-subtle", "--sv-accent-text"]) assert.ok(on(ink, "--sv-bg") >= 4.5, `${theme}: ${ink} on the page`);
    // Hanging up: its icon on its red, and the red on the dock, 3:1.
    assert.ok(on("--sv-on-hang-up", "--sv-hang-up") >= 3, `${theme}: hang up's icon`);
    assert.ok(on("--sv-on-hang-up", "--sv-hang-up-hover") >= 3, `${theme}: hang up's icon, hovered`);
    assert.ok(on("--sv-hang-up", "--sv-surface-raised") >= 3, `${theme}: hang up on the dock`);
    assert.ok(on("--sv-accent-text", "--sv-accent-soft") >= 4.5, `${theme}: captions on`);
  }
});
