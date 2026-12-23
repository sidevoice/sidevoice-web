const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The captions' two plain looks (stage-voice.css). The room's stage writes on the page (decided 2026-12-22: `.stage-captions`): no box, its
 * words AA on the page in both themes, the ones to come included. The desktop card's avatar stands over whatever is on the screen and
 * keeps the lower third (decided 2026-12-03, 2026-12-04 for the card: `.stage-voice[data-look="lower-third"]`): words and marks AA over
 * the brightest thing behind its box. The title card and the picture keep today's white cards; no other look is left. The dock's captions
 * button stands alone (no caret beside it). */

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
  assert.ok(lower.length > 10);
  for (const rule of lower) for (const part of rule.selector.split(/,(?![^(]*\))/)) {
    assert.ok(part.trim().startsWith(LT), `${part}: not the lower third on the stage's voice layer`);
  }
  assert.ok(!/docked-voice[^{]*data-look/.test(css), "the lower third's paint is the stage layer's, not a copy for the docked cards");
  for (const gone of ["split", "karaoke", "minimal", "bubble"]) assert.ok(!css.includes(`[data-look="${gone}"]`), `${gone} is left`);
  for (const gone of ["vcap-speaker", "data-sv-captions", "lit-above"]) assert.ok(!css.includes(gone), `${gone} is left`);
});

test("the lower third's rules come after every card rule they tie with, two lines a page", () => {
  const paint = css.indexOf(`${LT} > .vcap.card:not(.pill) {`);
  for (const earlier of [".vcap.card.person.sent {", ".vcap.card.pill {", '[data-theme="dark"] .vcap.card {']) assert.ok(css.indexOf(earlier) < paint, `${earlier} after the lower third's paint`);
  // Two lines a page and as many for what was sent, read off the cards (StageCaptions says how many).
  assert.match(declared(`${LT} > .vcap.agent .paged-text`, "height"), /var\(--paged-lines, 2\)/);
  assert.match(declared(`${LT} > .vcap.sent .vcap-said > span`, "-webkit-line-clamp"), /var\(--vcap-lines, 2\)/);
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
  assert.match(dock, /\.call-bar:not\(\.card-call-bar\) \{ --sv-call-button: clamp\(40px, calc\(\(100vw - 96px\) \/ 6\), 56px\); \}/);
});

/* Contrast, WCAG 2: a colour composited over the scene behind it at its alpha. */
const hex = (h) => [1, 3, 5].map((at) => parseInt(h.slice(at, at + 2), 16));
const over = (top, alpha, under) => top.map((c, k) => c * alpha + under[k] * (1 - alpha));
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const rgba = (text) => { const m = /rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/.exec(text); return { rgb: [+m[1], +m[2], +m[3]], alpha: +m[4] / 100 }; };
const WHITE = [255, 255, 255];
const box = rgba(declared(`${LT} > .vcap.card:not(.pill)`, "--vcap-fill"));
const boxOnWhite = over(box.rgb, box.alpha, WHITE);

test("words are AA over the brightest scene: the reply white, its words not said yet, what the person sent in their lila", () => {
  assert.equal(declared(`${LT} > .vcap.card:not(.pill)`, "--vcap-ink"), "#fff");
  assert.ok(ratio(WHITE, boxOnWhite) >= 7, "the reply's words");
  const quiet = Number(declared(`${LT} > .vcap .lit-base`, "opacity"));
  assert.ok(ratio(over(WHITE, quiet, boxOnWhite), boxOnWhite) >= 4.5, "not said yet");
  const lila = declared(`${LT} > .vcap.card.sent`, "--vcap-ink");
  assert.notEqual(lila.toLowerCase(), "#fff", "the person's words keep apart from the reply's");
  assert.ok(ratio(hex(lila), boxOnWhite) >= 4.5, "the person's words");
  // their box's hairline in their lila too
  assert.match(declared(`${LT} > .vcap.card.sent`, "--vcap-edge"), /rgb\(217 203 245 \/ \d+%\)/);
});

test("marks are 3:1 on the box: the pill's bars, every delivery state", () => {
  assert.ok(ratio(hex(declared(`${LT} .vcap .turn-bars`, "color")), boxOnWhite) >= 3, "pill bars");
  const mark = (state) => `${LT} .vcap-receipt${state}`;
  for (const state of ['[data-state="read"]', ':is([data-state="uncertain"], [data-state="not_sent"])']) assert.ok(ratio(hex(declared(mark(state), "color")), boxOnWhite) >= 3, state);
  for (const state of ["", '[data-state="unconfirmed"]']) { const c = rgba(declared(mark(state), "color")); assert.ok(ratio(over(c.rgb, c.alpha, boxOnWhite), boxOnWhite) >= 3, state || "base"); }
});

test("the desktop card's avatar wears the lower third as it is: its column is the stage's layer, sized to what it holds", () => {
  const card = fs.readFileSync(__dirname + "/../src/call-controls/call-card.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  // Nothing of the lower third's paint is repeated on the card (one source: stage-voice.css).
  for (const own of ["--vcap-fill", "--vcap-ink", "--vcap-edge", "-webkit-line-clamp"]) assert.ok(!card.includes(own), own + " repainted on the card");
  // The column keeps its content's width (the person's pill alone is centred on the creature wherever it fits); only the box takes the
  // column's widest.
  assert.match(card, /\.avatar-voice \{[^}]*width: max-content/);
  assert.ok(!/\.avatar-voice\.stage-voice\[data-look="lower-third"\] \{[^}]*width:/.test(card), "the lower third's column has a width of its own");
  assert.match(card, /\.avatar-voice\.stage-voice\[data-look="lower-third"\] > \.vcap\.card:not\(\.pill\) \{ width: min\(var\(--avatar-col\)/);
});

/* The room's stage. */
const onPage = (selector, property) => page.filter((rule) => rule.selector === selector).map((rule) => rule.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim()).find(Boolean);

test("on the page there is no box: no fill, edge, shadow or corner; the row keeps two lines' height whatever it holds, and no word leaves it", () => {
  const card = ".stage-captions > .vcap.card";
  for (const [property, value] of [["background", "none"], ["border", "0"], ["box-shadow", "none"], ["border-radius", "0"], ["padding", "0"], ["max-width", "100%"], ["overflow-wrap", "anywhere"], ["position", "static"]]) assert.equal(onPage(card, property), value, property);
  assert.equal(onPage(".stage-captions", "height"), "calc(2 * var(--lhA))");
  assert.equal(onPage(".stage-captions", "flex"), "none");
  // Never under a readable size, whatever the window; lines on whole pixels; the person's size multiplies it.
  assert.match(onPage(".stage-captions", "--fsA"), /^calc\(clamp\(22px, .+, 34px\) \* var\(--captions-scale, 1\)\)$/);
  assert.match(onPage(".stage-captions", "--lhA"), /^round\(.+, 1px\)$/);
});

test("on the page every word is AA in both themes: said, still to come, the person's", () => {
  assert.equal(onPage(".stage-captions > .vcap.card", "--vcap-ink"), "var(--sv-text)");
  assert.equal(onPage(".stage-captions > .vcap .lit-base", "opacity"), "1", "the words to come are quiet by their ink, never faded");
  assert.equal(onPage(".stage-captions > .vcap .lit-base", "color"), "var(--sv-text-subtle)");
  assert.equal(onPage(".stage-captions > .vcap.card.person", "--vcap-ink"), "var(--sv-accent-text)");
  const tokens = fs.readFileSync(__dirname + "/../src/ui/styles/tokens.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const at = tokens.indexOf('[data-theme="dark"] {');
  for (const [theme, text] of [["light", tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), at)], ["dark", tokens.slice(at)]]) {
    const colour = (name) => hex(text.match(new RegExp(`${name}: (#[0-9a-f]{6})\\b`))[1]);
    for (const ink of ["--sv-text", "--sv-text-subtle", "--sv-accent-text"]) assert.ok(ratio(colour(ink), colour("--sv-bg")) >= 4.5, `${theme}: ${ink} on the page`);
    // Hanging up: its icon on its red, and the red on the dock, 3:1.
    assert.ok(ratio(colour("--sv-on-hang-up"), colour("--sv-hang-up")) >= 3, `${theme}: hang up's icon`);
    assert.ok(ratio(colour("--sv-on-hang-up"), colour("--sv-hang-up-hover")) >= 3, `${theme}: hang up's icon, hovered`);
    assert.ok(ratio(colour("--sv-hang-up"), colour("--sv-surface-raised")) >= 3, `${theme}: hang up on the dock`);
    assert.ok(ratio(colour("--sv-accent-text"), colour("--sv-accent-soft")) >= 4.5, `${theme}: captions on`);
  }
});
