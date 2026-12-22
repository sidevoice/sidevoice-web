const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* What the Slider, the Swap and a wide Row are drawn by (T21), the parts no jsdom test can see: the native thumb lined up
 * with the drawn one, ↺ out of sight at normal, the motion held for reduced motion and a still page, forced colours, and
 * the value going under the track rather than cut off where it is narrow. */

// A stylesheet, comments out and one space per run of whitespace.
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("ui/styles/components.css");
/** The bodies of every rule whose whole selector is `selector`, inside `text`, as one. */
const rule = (text, selector) => {
  const found = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.trim() === selector);
  assert.ok(found.length, selector);
  return found.map((match) => match[2]).join(" ");
};
/** The inside of the at-rule whose prelude is `prelude` (the first one holding `marker`, when given). */
const block = (text, prelude, marker = "") => {
  let start = -1;
  for (let at = text.indexOf(prelude + " {"); at >= 0; at = text.indexOf(prelude + " {", at + 1)) {
    const inside = body(text, at + prelude.length + 1);
    if (inside.includes(marker)) { start = at; break; }
  }
  assert.ok(start >= 0, prelude + " " + marker);
  return body(text, start + prelude.length + 1);
};
function body(text, from) {
  let depth = 0, i = from;
  for (; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}" && --depth === 0) break;
  }
  return text.slice(from + 1, i);
}

test("the native thumb is the drawn thumb's size in every engine, and WebKit's is brought down to the middle of the hit area", () => {
  for (const thumb of [".ui-slider-input::-webkit-slider-thumb", ".ui-slider-input::-moz-range-thumb"]) {
    assert.match(rule(css, thumb), /width: var\(--sl-thumb\); height: var\(--sl-thumb\);/, thumb);
  }
  assert.match(rule(css, ".ui-slider-input::-webkit-slider-thumb"), /margin-top: calc\(\(var\(--sl-hit\) - var\(--sl-thumb\)\) \/ 2\);/);
  // The input is the hit area, centred on the drawn control, 44px to touch.
  assert.match(rule(css, ".ui-slider-input"), /top: calc\(\(var\(--sl-control\) - var\(--sl-hit\)\) \/ 2\);.*height: var\(--sl-hit\);.*opacity: 0;/);
  assert.match(block(css, "@media (pointer: coarse)", ".ui-slider"), /\.ui-slider \{ --sl-hit: 44px; \}/);
  // The drawn thumb rides a rail as long as the travel (the track less one thumb), as the native one does.
  assert.match(rule(css, ".ui-slider-rail"), /width: calc\(100% - var\(--sl-thumb\)\); translate: calc\(\(var\(--p, 0\) - 1\) \* 100%\) 0;/);
  assert.match(rule(css, ".ui-slider-thumb"), /left: 100%; width: var\(--sl-thumb\);/);
});

test("↺ keeps its room at normal, faded, smaller and blurred, and hidden once faded (out of the tab order and unheard)", () => {
  const hidden = rule(css, ".ui-slider-restore:not([data-shown])");
  assert.match(hidden, /opacity: 0; filter: blur\(2px\); scale: \.6; visibility: hidden;/);
  assert.match(hidden, /visibility 0s linear var\(--sv-dur-fast\)/);
  assert.doesNotMatch(hidden, /display: none|width: 0/);
});

test("too narrow for a track beside the value, the value and ↺ go under the track at its end, never cut off", () => {
  assert.match(rule(css, ".ui-slider"), /flex-wrap: wrap;/);
  assert.match(rule(css, ".ui-slider-control"), /flex: 1 1 72px; min-width: 0;/);
  assert.match(rule(css, ".ui-slider-value"), /flex: none;.*margin-inline-start: auto;/);
});

test("a key or ↺ glides on the standard spring, a drag and a still page do not, and reduced motion only fades", () => {
  assert.match(rule(css, ".ui-slider-rail"), /transition: translate var\(--sv-spring-standard-dur\) var\(--sv-spring-standard\);/);
  assert.match(rule(css, ".ui-slider[data-dragging] :is(.ui-slider-rail, .ui-slider-fill)"), /transition: none;/);
  assert.match(rule(css, ':root[data-motion="still"] :is(.ui-slider-rail, .ui-slider-fill)'), /transition: none;/);
  assert.match(block(css, "@media (prefers-reduced-motion: reduce)", ".ui-slider-restore"), /\.ui-slider-restore:not\(\[data-shown\]\) \{ scale: 1; \}/);
  const swap = block(css, "@media (prefers-reduced-motion: reduce)", ".ui-swap-face");
  assert.match(swap, /\.ui-swap-face:not\(\[data-shown\]\) \{ transform: none; \}/);
  assert.match(rule(css, ':root[data-motion="still"] .ui-swap-face:not([data-shown])'), /filter: none; transform: none;/);
});

test("forced colours: the track keeps an edge, the fill the highlight, and a disabled slider reads as disabled", () => {
  const forced = block(css, "@media (forced-colors: active)", ".ui-slider-track");
  assert.match(forced, /\.ui-slider-track \{ box-shadow: none; border: 1px solid CanvasText; \}/);
  assert.match(forced, /background: Highlight;/);
  assert.match(forced, /\.ui-slider\[data-disabled\] :is\(\.ui-slider-thumb, \.ui-slider-fill\)[^{]*\{ background: GrayText; \}/);
});

test("a Slider and a wide Row take the field's column; stacked on a phone, the whole width", () => {
  assert.match(css, /\.ui-row-control:has\(> \.ui-select, > \.ui-input, > \.ui-slider\), \.ui-row--wide > \.ui-row-control \{ width: clamp\(220px, 50cqi, 336px\); \}/);
  const narrow = block(css, "@container (max-width: 519px)", ".ui-row");
  assert.match(rule(narrow, ".ui-row:not(:has(.ui-switch)) .ui-row-control"), /width: auto;/);
  // An IconSwap leads a Button's label as an icon does: its side 2px less padding, at every size (the size's --b-pad).
  assert.match(css, /\.ui-button:not\(\.ui-button--icon, \.ui-button--link, \[data-icon-end\]\):has\(> \.ui-button-content > :is\(svg, \.ui-swap--icon\):first-child\) \{ padding-inline-start: calc\(var\(--b-pad\) - 2px\); \}/);
  assert.match(css, /\.ui-button--sm \{ --b-pad: var\(--sv-space-3\);/);
});

test("the try's bar comes in by a keyframe and fades out by a transition the component times, so a press mid-fade turns it back", () => {
  const settings = read("features/settings/settings.css");
  const time = rule(settings, ".thinking-sound-try-time");
  assert.match(time, /animation: thinking-sound-try-in [^;]* backwards;/);
  assert.match(time, /transition: opacity var\(--try-leave, 160ms\)/);
  assert.match(rule(settings, ".thinking-sound-try-time[data-leaving]"), /opacity: 0;/);
  assert.match(rule(settings, ':root[data-motion="still"] :is(.thinking-sound-try-time, .thinking-sound-try-time:dir(rtl))'), /--try-from: 0px;/);
  assert.match(fs.readFileSync(__dirname + "/../src/features/settings/ThinkingSoundRows.tsx", "utf8"), /"--try-leave": `\$\{LEAVE_MS\}ms`/);
});
