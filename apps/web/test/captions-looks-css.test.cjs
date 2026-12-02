const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The captions' looks (an open decision, lib/captions-look.ts; stage-voice.css "The captions' looks"): each look's rules are the
 * stage's voice layer's alone (the desktop card's docked cards keep today's), never resize a card the framing measures (the room
 * the creature makes is today's), undo the karaoke's word-by-word reveal where motion is still, and keep words AA over the
 * brightest (or, for dark ink, the darkest) scene. */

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
const looks = all.filter((rule) => /data-look/.test(rule.selector));
const LOOKS = ["lower-third", "split", "karaoke", "minimal", "bubble"];

test("every look has rules, and every one of them is the stage's voice layer's", () => {
  for (const look of LOOKS) assert.ok(looks.some((rule) => rule.selector.includes(`[data-look="${look}"]`)), look);
  for (const rule of looks) for (const part of rule.selector.split(/,(?![^(]*\))/)) {
    assert.match(part, /\.stage-voice\[data-(phone|look)/, `${part}: not on the stage's voice layer`);
  }
  assert.ok(!looks.some((rule) => /docked-voice/.test(rule.selector)), "a look reaches the desktop card's docked cards");
});

test("no look resizes or moves a card the framing measures: each rule on the layer's cards leaves .meas out", () => {
  const cards = looks.filter((rule) => /> \.vcap/.test(rule.selector));
  assert.ok(cards.length > 20);
  for (const rule of cards) for (const part of rule.selector.split(/,(?![^(]*\))/)) {
    assert.match(part, /> \.vcap[^ ]*:not\(\.meas/, `${part}: would reach a measured card`);
  }
});

test("karaoke: the words not said yet are hidden, and shown whole where motion is still (the page's choice and reduced motion)", () => {
  const hidden = looks.find((rule) => rule.selector === '.stage-voice[data-look="karaoke"] > .vcap:not(.meas) .lit-base' && !rule.media);
  assert.match(hidden.body, /opacity: 0/);
  const still = looks.find((rule) => rule.selector.startsWith(':root[data-motion="still"] .stage-voice[data-look="karaoke"]') && /\.lit-base$/.test(rule.selector));
  assert.match(still.body, /opacity: 1/);
  const reduced = looks.find((rule) => rule.media === "@media (prefers-reduced-motion: reduce)" && /data-look="karaoke"/.test(rule.selector) && /\.lit-base$/.test(rule.selector));
  assert.match(reduced.body, /opacity: 1/);
});

test("what moves in a look is opacity or a transform, never a hover, and the minimal shade fades rather than rising", () => {
  for (const rule of looks) assert.ok(!/:hover/.test(rule.selector), rule.selector);
  const keyframes = [...raw.matchAll(/@keyframes\s+vcap-fade-out\s*\{([\s\S]*?)\}\s*\}/g)];
  assert.equal(keyframes.length, 1);
  assert.match(keyframes[0][1], /^\s*to\s*\{\s*opacity: 0;\s*$/);
  const minimal = looks.find((rule) => rule.selector === '.stage-voice[data-look="minimal"] > .vcap.card:not(.meas, .pill)');
  assert.match(minimal.body, /animation: vcap-show /);
  assert.match(minimal.body, /transform: none/);
});

/* Contrast, WCAG 2: a colour composited over the scene behind it at its alpha. */
const hex = (h) => [1, 3, 5].map((at) => parseInt(h.slice(at, at + 2), 16));
const over = (top, alpha, under) => top.map((c, k) => c * alpha + under[k] * (1 - alpha));
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const rgba = (text) => { const m = /rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/.exec(text); return { rgb: [+m[1], +m[2], +m[3]], alpha: +m[4] / 100 }; };
const declared = (selector, property) => looks.find((rule) => rule.selector === selector && !rule.media)?.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim();
const opacity = (selector) => Number(declared(selector, "opacity"));
const WHITE = [255, 255, 255], BLACK = [0, 0, 0], DARKEST_SKIN = hex("#5e6b7a");

test("words are AA over any scene: light words on the brightest, dark ink on the darkest", () => {
  // A — the box's fill over a white scene; the words white, the ones not said yet at their opacity, the agent's name its tone lifted.
  const box = rgba(declared('.stage-voice[data-look="lower-third"] > .vcap.card:not(.meas)', "--vcap-fill"));
  const boxOnWhite = over(box.rgb, box.alpha, WHITE);
  assert.ok(ratio(WHITE, boxOnWhite) >= 7, "lower third words");
  const quiet = opacity('.stage-voice[data-look="lower-third"] > .vcap:not(.meas) .lit-base');
  assert.ok(ratio(over(WHITE, quiet, boxOnWhite), boxOnWhite) >= 4.5, "lower third, not said yet");
  assert.match(declared('.stage-voice[data-look="lower-third"] .vcap.agent .vcap-speaker', "color"), /color-mix\(in srgb, var\(--av-color, #c9b6ec\) 32%, #fff\)/);
  assert.ok(ratio(over(DARKEST_SKIN, 0.32, WHITE), boxOnWhite) >= 4.5, "lower third, the darkest creature's name");
  assert.ok(ratio(hex(declared('.stage-voice[data-look="lower-third"] .vcap.person .vcap-speaker', "color")), boxOnWhite) >= 4.5, "lower third, You");
  // D — the shade where the words are (its second stop) over a white scene.
  const shade = rgba(/rgb\(\d+ \d+ \d+ \/ \d+%\) calc/.exec(declared('.stage-voice[data-look="minimal"] > .vcap.card:not(.meas, .pill)', "background"))[0]);
  const shadeOnWhite = over(shade.rgb, shade.alpha, WHITE);
  assert.ok(ratio(WHITE, shadeOnWhite) >= 4.5, "minimal words");
  assert.ok(ratio(over(WHITE, opacity('.stage-voice[data-look="minimal"] > .vcap:not(.meas) .lit-base'), shadeOnWhite), shadeOnWhite) >= 4.5, "minimal, not said yet");
  assert.ok(ratio(hex(declared('.stage-voice[data-look="minimal"] > .vcap.card.person:not(.meas, .pill)', "--vcap-ink")), shadeOnWhite) >= 4.5, "minimal, the person's");
  // C — the band over a black scene, its dark ink, the line before faded.
  const band = rgba(declared('.stage-voice[data-look="karaoke"] > .vcap.card:not(.meas, .pill)', "--vcap-fill"));
  const bandOnBlack = over(band.rgb, band.alpha, BLACK);
  const ink = hex(declared('.stage-voice[data-look="karaoke"] > .vcap.card:not(.meas, .pill)', "--vcap-ink"));
  assert.ok(ratio(ink, bandOnBlack) >= 7, "karaoke words");
  assert.ok(ratio(over(ink, opacity('.stage-voice[data-look="karaoke"] > .vcap:not(.meas) .lit-above > .lit-words'), bandOnBlack), bandOnBlack) >= 4.5, "karaoke, the line before");
  // E — the agent's balloon in the darkest creature's skin; the words not said yet at their opacity of the ink.
  const skin = over(DARKEST_SKIN, 0.22, WHITE), bubbleInk = hex(declared('.stage-voice[data-look="bubble"] > .vcap.card:not(.meas, .pill)', "--vcap-ink"));
  assert.ok(ratio(over(bubbleInk, opacity('.stage-voice[data-look="bubble"] > .vcap:not(.meas) .lit-base'), skin), skin) >= 4.5, "balloon, not said yet");
});
