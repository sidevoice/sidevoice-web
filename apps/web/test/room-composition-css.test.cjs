const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The room's composition (decided 2026-12-22: the plain stage; styles/app.css "The room's composition"). It is the product's rules, with no
 * switch: one page, the conversations' column sunk beside it behind a hairline, the call on the page itself with a 20px gutter (the call
 * bar's and the notices' too); a phone's header sunk, its gutter 12px; the transcript a plane beside the call, one surface in every layout
 * (test/transcript-surface-css.test.cjs). */
const web = path.join(__dirname, ".."), src = path.join(web, "src");
const raw = (file) => fs.readFileSync(path.join(web, file), "utf8");
const read = (file) => raw(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const app = read("src/styles/app.css"), room = read("src/features/room/room.css"), stage = read("src/features/call/call-view.css");
const transcript = read("src/features/conversation/transcript.css"), card = read("src/call-controls/call-card.css");
const PHONE = "@media (max-width: 559px), (max-width: 899px) and (pointer: coarse) {";
/** The body of the first rule `head {` in `from` (after `after`, if given). */
const rule = (from, head, after = 0) => { const at = from.indexOf(head + " {", after); assert.notEqual(at, -1, `${head} has a rule`); return from.slice(at, from.indexOf("}", at)); };
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);

test("no switch is left: no data-sv-shell, no --shell-* token, no lib/shell, no Shell toolbar, playground row or options story", () => {
  const files = [...walk(src), ...walk(path.join(web, ".storybook"))].filter((file) => /\.(css|tsx?|mdx?)$/.test(file));
  const found = [];
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const pattern of [/data-sv-shell/, /--shell-[a-z]/, /--float-wash/, /--stage-halo/, /lib\/shell\b/, /\bSHELLS\b/, /SHELL_CALLBAR/, /callbarFor/, /shellFrames/, /float-depth|float-tinted|float-glow/]) {
      if (pattern.test(text)) found.push(`${path.relative(web, file)}: ${pattern}`);
    }
  }
  assert.deepEqual(found, []);
  assert.equal(fs.existsSync(path.join(src, "lib/shell.ts")), false);
  assert.equal(fs.existsSync(path.join(src, "app/ShellOptions.stories.tsx")), false);
  assert.doesNotMatch(raw(".storybook/preview.tsx"), /shell:|title: "Shell"/);
  assert.doesNotMatch(raw("src/playground/DevPanel.tsx"), /Room composition|pg-shell/);
  // A choice stored while it was open is forgotten at start, as every decided variant's is.
  assert.match(raw("src/main.tsx"), /forgetVariant\("shell"\);/);
});

test("the composition is the default rules: the page, the sunk column, the gutter; the stage has no ground of its own", () => {
  assert.match(app, /:root \{ --room-gutter: var\(--sv-space-5\); \}/);
  assert.match(app, new RegExp(`${PHONE.replace(/[()]/g, "\\$&")} :root \\{ --room-gutter: var\\(--sv-space-3\\); \\} \\}`));
  // The page, under the call, its bar (which has no ground of its own) and the waiting screens.
  assert.match(rule(room, ".room-shell"), /background: var\(--sv-bg\);/);
  assert.doesNotMatch(rule(stage, ".call-bar"), /background/);
  assert.doesNotMatch(rule(stage, ".call-stage"), /background|border|shadow/);
  // The conversations' column sunk a hair below it, a hairline on its inner edge, flat; a phone's header sunk the same way.
  const side = rule(room, ".conversation-sidebar");
  assert.match(side, /--side-bg: var\(--sv-bg-sunken\); --side-edge: var\(--sv-hairline\); --side-edge-w: 1px; --side-radius: 0px; --side-shadow: none;/);
  assert.match(side, /border-inline-end: var\(--side-edge-w\) solid var\(--side-edge\);[^}]*background: var\(--side-bg\); box-shadow: var\(--side-shadow\);/);
  const header = rule(room, ".room-header");
  assert.match(header, /--dot-ring: var\(--sv-bg-sunken\);/);
  assert.match(header, /border-bottom: 1px solid var\(--sv-hairline\); background: var\(--sv-bg-sunken\);/);
  // The gutter: the stage's sides, the call bar's and the notices'.
  assert.match(rule(stage, ".call-stage"), /padding: 0 var\(--room-gutter\);/);
  assert.match(rule(stage, ".call-bar"), /padding: var\(--sv-space-2\) var\(--room-gutter\) calc\(var\(--room-gutter\) \+ var\(--sv-inset-bottom\)\);/);
  assert.match(rule(app, ".room-notices"), /padding-inline: var\(--room-gutter\);/);
  // The band as tall as every top band.
  assert.match(rule(stage, ".stage-band"), /height: var\(--sv-header-height\);/);
});

test("the floating card keeps its own tile and bar: it loads none of the room's composition, and says its own corner and padding", () => {
  // The card's page (call-controls/main.tsx) loads no styles/app.css, so --room-gutter is not there: the tile's
  // and the bar's own rules must say what they draw over the room's.
  assert.doesNotMatch(raw("src/call-controls/main.tsx"), /styles\/app\.css/);
  assert.match(card, /\.floating-card \.stage-tile\[data-mood\]\[data-card\] \{[^}]*border: 0; box-shadow: none; border-radius: var\(--sv-radius-xl, 14px\); \}/);
  assert.match(card, /\.floating-card \.card-call-bar \{[^}]*padding: 0 0 10px; background: none; \}/);
});

test("the transcript is a plane beside the call: flush, a hairline on its inner edge, its .28s fade and slide (.25s over the call); held still, at once", () => {
  assert.match(rule(transcript, ".call-layout > .transcript"), /margin: 0;[^}]*border-width: 0 0 0 1px; border-color: var\(--sv-hairline\);/);
  assert.doesNotMatch(rule(transcript, ".call-layout > .transcript"), /border-radius|box-shadow/);
  const desktop = transcript.slice(transcript.indexOf("@media (min-width: 900px) {"));
  assert.match(desktop, /^@media \(min-width: 900px\) \{ \.call-layout > \.transcript \{ --tr-move: \.28s; transition: width var\(--tr-move\) var\(--sv-ease\), border-width var\(--tr-move\) var\(--sv-ease\), opacity var\(--sv-dur-base\) var\(--sv-ease\), transform var\(--tr-move\) var\(--sv-ease\); \}/);
  assert.match(desktop, /\.call-layout > \.transcript:not\(\[data-open\]\) \{ display: flex; width: 0; border-width: 0; opacity: 0; transform: translateX\(24px\); visibility: hidden;/);
  const compact = transcript.slice(transcript.indexOf("@media (min-width: 560px) and (max-width: 899px) and (pointer: fine) {"));
  assert.match(compact, /--tr-move: \.25s; transform: translateX\(calc\(100% \+ 24px\)\); visibility: hidden; transition: transform var\(--tr-move\) ease, visibility 0s linear var\(--tr-move\);/);
  // Held still (lib/motion.ts) both go and come at once: the rule outranks the layouts' (four classes and attributes to their three).
  assert.match(transcript, /:root\[data-motion="still"\] \.call-layout > \.transcript \{ --tr-move: 0s; \}/);
  // Reduced motion: the docked panel never transitions; the page makes every other transition at once.
  assert.match(transcript, /@media \(min-width: 900px\) and \(prefers-reduced-motion: reduce\) \{ \.call-layout > \.transcript, \.call-layout > \.transcript:not\(\[data-open\]\) \{ transition: none; \} \}/);
  assert.match(app, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ scroll-behavior: auto !important; transition-duration: \.01ms !important;/);
});

test("AA on the composition's grounds, light and Grafito: the quiet inks on the sunk column and header and on the page", () => {
  const tokens = raw("src/ui/styles/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const themes = { light: tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), tokens.indexOf('[data-theme="dark"] {')), dark: tokens.slice(tokens.indexOf('[data-theme="dark"] {')) };
  const hex = (text, name) => { const found = text.match(new RegExp(`${name}: (#[0-9a-f]{6})\\b`)); assert.ok(found, `${name} is a colour`); return found[1].match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16)); };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  // The grounds as the rules name them (so a ground changed here is checked here too).
  assert.match(rule(room, ".room-shell"), /var\(--sv-bg\)/);
  assert.match(rule(room, ".conversation-sidebar"), /--side-bg: var\(--sv-bg-sunken\)/);
  for (const [theme, text] of Object.entries(themes)) {
    // The column's quiet labels and counts, the phone header's; the call bar's join line and the waiting screens' words on the page.
    for (const ground of ["--sv-bg-sunken", "--sv-bg"]) {
      for (const ink of ["--sv-text", "--sv-text-muted", "--sv-text-subtle"]) {
        const r = ratio(hex(text, ink), hex(text, ground));
        assert.ok(r >= 4.5, `${theme}: ${ink} on ${ground} ${r.toFixed(2)}:1`);
      }
    }
  }
});

test("a phone on its side: a short notice alone hangs over the words' column, so the creature keeps its height; the rest stay over the stage", () => {
  const short = stage.slice(stage.indexOf("@media (max-height: 500px) and (min-aspect-ratio: 1 / 1)"));
  const [, selector, body] = short.match(/(\.room-notices:is\([^{]*)\{([^}]*)\}/);
  assert.match(body, /position: absolute;/);
  // Each only without any other notice, on a stage with a conversation, and not where Can't receive hangs already.
  for (const notice of [".update-notice", ".listen-only-notice"]) assert.ok(selector.includes(`:has(${notice}):not(:has(.ui-alert:not(${notice})))`), notice);
  assert.ok(selector.includes(".call-stage:not([data-empty])") && selector.includes(":not(:has(+ .call-column .stage-holding))"));
});
