const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The room's stylesheet, comments out and one space per run of whitespace, as rules: selector and body; and what holds
// under reduced motion.
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/room/room.css");
const rules = (text) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const outside = rules(css);
const find = (list, selector) => list.find((rule) => rule.selector === selector);
// The light is a StatusDot (T20): its colours, its blink and its stillness are the primitive's (ui/styles/components.css), the avatar
// only places it and says which kind it is (ConversationAvatar.tsx).
const ui = read("ui/styles/components.css");
const dots = rules(ui).filter((rule) => rule.selector.includes(".ui-dot"));
const avatar = fs.readFileSync(__dirname + "/../src/features/call/ConversationAvatar.tsx", "utf8");

test("a conversation's light is the fixed colour of its state, from the tokens in one place", () => {
  const tokens = read("ui/styles/tokens.css");
  // Scheme E (the operator's, 2026-11-05): one edit to swap (ui/styles/tokens.css, the module's); nothing else spells a state's colour.
  const scheme = { listening: "#2fb67c", speaking: "#3d8bfd", working: "#6b4fd8", attention: "#e0a82e", muted: "#e5484d", idle: "#b9b3c4", offline: "#8a8594" };
  for (const [state, colour] of Object.entries(scheme)) assert.match(tokens, new RegExp(`--sv-state-${state}: ${colour};`), state);
  // The dot's kinds read the state tokens (the StatusDot's), and can't receive is the mustard of "needs you" (attention).
  for (const kind of ["listening", "speaking", "working", "idle", "offline"])
    assert.match(find(dots, `.ui-dot[data-kind="${kind}"]`).body, new RegExp(`--dot-color: var\\(--sv-state-${kind}\\)`), kind);
  assert.match(find(dots, '.ui-dot[data-kind="attention"]').body, /--dot-color: var\(--sv-status-attention\)/);
  assert.match(tokens, /--sv-status-attention: var\(--sv-state-attention\);/);
  assert.match(avatar, /kind === "holding" \? "attention" : kind/, "can't receive is attention on the light that is not a card's");
  // The room spells no colour for it: it only places it.
  for (const rule of outside.filter((rule) => rule.selector.includes(".state-dot"))) assert.doesNotMatch(rule.body, /background|animation|--dot-color/, rule.selector);
  // The dark theme lightens the chromatic ones, in the same file; the greys stay.
  const dark = tokens.slice(tokens.indexOf('[data-theme="dark"] { --sv-state-'));
  for (const state of ["listening", "speaking", "working", "attention", "muted"]) assert.match(dark, new RegExp(`--sv-state-${state}: #[0-9a-f]{6};`), state);
  for (const state of ["idle", "offline"]) assert.doesNotMatch(dark, new RegExp(`--sv-state-${state}:`), state);
  assert.doesNotMatch(read("styles/tokens.css"), /--sv-state-/);
});

test("working blinks; where motion is reduced it holds still, with a halo that still tells it from the rest", () => {
  assert.match(avatar, /live=\{kind === "working" \? "blink" : false\}/);
  assert.match(find(dots, '.ui-dot[data-live="blink"]').body, /animation: sv-dot-blink 1\.2s var\(--sv-ease-in-out\) infinite/);
  assert.match(ui, /@keyframes sv-dot-blink \{ 50% \{ opacity: \.25; \} \}/);
  const at = ui.indexOf("@media (prefers-reduced-motion: reduce) { .ui-dot[data-live]");
  assert.notEqual(at, -1, "a reduced-motion rule for the dot");
  const still = ui.slice(at, ui.indexOf("} }", at) + 3);
  assert.match(still, /\.ui-dot\[data-live\] \{ animation: none; \}/);
  assert.match(still, /\.ui-dot\[data-live="blink"\] \{ --dot-still: 0 0 0 calc\(var\(--dot-ring-width, 0px\) \+ 2px\) color-mix\(in srgb, var\(--dot-color, currentColor\) 45%, transparent\); \}/);
});

test("a card's creature stands out of its square; the card is ringed in amber when it needs the person", () => {
  assert.match(find(outside, ".conversation-avatar[data-pop]").body, /width: 34px; height: 34px; margin-top: 7px; overflow: visible/);
  // The square is a layer of its own under the creature (T41: the rail fades it): the creature's box's ::before, where its
  // colour is (--av-color is set on .sv-avatar by CharacterAvatar, so a layer on .conversation-avatar would never see it),
  // under the drawing in the box's own stacking context; the box itself paints nothing.
  const square = find(outside, ".conversation-avatar[data-pop] .sv-avatar::before").body;
  assert.match(square, /content: ""; position: absolute; z-index: -1; inset: 0; border-radius: 30%/);
  assert.match(square, /radial-gradient\(circle at 50% 70%, color-mix\(in srgb, var\(--av-color\) 34%, transparent\), var\(--sv-accent-soft\) 72%\)/);
  const box = find(outside, ".conversation-avatar[data-pop] .sv-avatar").body;
  assert.match(box, /isolation: isolate/);
  assert.doesNotMatch(box, /background|border-radius/);
  assert.match(fs.readFileSync(__dirname + "/../src/features/avatar/CharacterAvatar.tsx", "utf8"), /style=\{avatarTone\(/, "--av-color is set on the creature's box");
  // The round avatar's tint (a phone's header) is the other avatars' alone: none is under a card's creature.
  assert.doesNotMatch(find(outside, ".conversation-avatar .sv-avatar").body, /background/);
  assert.match(find(outside, ".conversation-avatar:not([data-pop]) .sv-avatar").body, /background: color-mix\(in srgb, var\(--av-color\) 22%, var\(--sv-surface\)\)/);
  assert.match(find(outside, '[data-theme="dark"] .conversation-avatar:not([data-pop]) .sv-avatar').body, /background: var\(--av-bg\)/);
  // The status rule's amber (T9): the mustard as a halo, the edge half way to the warning's ink so the ring holds 3:1.
  const ring = find(outside, ".sidebar-rows .participant-row:has(.conversation-avatar[data-attention])").body;
  assert.match(ring, /border-color: color-mix\(in srgb, var\(--sv-status-attention-edge\) 50%, var\(--sv-status-attention\)\)/);
  assert.match(ring, /box-shadow: 0 0 0 3px color-mix\(in srgb, var\(--sv-status-attention\) 24%, transparent\)/);
});

test("a card's dot is the connected green, blinks in the working colour, and the state's words stay uncoloured", () => {
  // Connected is the status rule's one green (ui/primitives/status.ts), not the listening state's.
  assert.match(avatar, /if \(kind === "working"\) return "working";\s*if \(pop\) return "connected";/);
  assert.match(find(dots, '.ui-dot[data-kind="connected"]').body, /--dot-color: var\(--sv-status-connected\)/);
  // Only the dot carries colour: no rule colours the state's words.
  for (const rule of outside.filter((rule) => /\.(sidebar-state|person-sub|participant-copy)/.test(rule.selector)))
    assert.doesNotMatch(rule.body, /(^|[; ])color: var\(--sv-state-/, rule.selector);
});

test("a working row has no light along its foot; its title names, the chosen one's heads, and the state is read in grey", () => {
  assert.doesNotMatch(css, /row-strip|sidebar-working-strip/);
  assert.match(find(outside, ".sidebar-rows .person-name").body, /font-weight: var\(--sv-weight-medium\);/);
  assert.match(find(outside, ".sidebar-rows .participant-row[data-selected] .person-name").body, /font-weight: var\(--sv-weight-semibold\)/);
  assert.match(find(outside, ".sidebar-rows .person-sub").body, /font-weight: var\(--sv-weight-regular\); color: var\(--sv-text-muted\)/);
  assert.ok(outside.some((rule) => rule.selector === ".sidebar-rows .person" && /font-family: var\(--sv-font-sans\)/.test(rule.body)), "the page's face on the card's button");
});

test("the transcript's Working row is led by the conversations' own working dot, from one place, and has no animated dots", () => {
  // The dot is the StatusDot the avatar wears: its working colour, its 1.2 s blink and its halo where motion is reduced are the primitive's.
  const transcript = read("features/conversation/transcript.css");
  assert.doesNotMatch(transcript, /\.working-label \.state-dot \{[^}]*(background|animation):/, "the row adds nothing of its own to the dot's colour or blink");
  assert.doesNotMatch(transcript, /transcript-ell/, "no animated three dots");
  assert.match(fs.readFileSync(__dirname + "/../src/features/conversation/LiveRows.tsx", "utf8"), /<StatusDot className="state-dot" kind="working" size="sm" live="blink" \/>/);
});

test("the floating card's conversation picker wears the same dot, placed by the avatar itself and ringed in its row's ground (T33)", () => {
  // The avatar places its own dot (conversation-avatar.css, imported by ConversationAvatar.tsx), and the card's page draws the
  // avatar, so the placement reaches the call-controls bundle with it.
  assert.match(avatar, /^import "\.\/conversation-avatar\.css";$/m);
  const placement = rules(read("features/call/conversation-avatar.css"));
  assert.match(find(placement, ".conversation-avatar > .state-dot").body, /position: absolute; right: 1px; bottom: 1px/);
  const card = fs.readFileSync(__dirname + "/../src/call-controls/CallCard.tsx", "utf8");
  assert.match(card, /import \{ ConversationAvatar \} from "\.\.\/features\/call\/ConversationAvatar";/);
  assert.match(card, /lead=\{\(row: ParticipantView\) => <ConversationAvatar row=\{row\} \/>\}/);
  // The card's sheet no longer hides it anywhere (T20 had: display none), nor places or restyles it: it sizes the avatar (30px)
  // and gives the ring its ground, the row's.
  const sheet = read("call-controls/call-card.css");
  const own = rules(sheet).filter((rule) => /\.state-dot\b|\.conversation-avatar\s*>|\.conversation-avatar \.ui-dot/.test(rule.selector));
  assert.deepEqual(own.map((rule) => rule.selector), []);
  // Every rule for a selector, the theme's nested ones too.
  const bodies = (selector) => rules(sheet).filter((rule) => rule.selector === selector).map((rule) => rule.body).join(" ");
  // (The title card's and the picture's picker, .card-panel.conversations: the avatar's list beside it is the room's own, room.css.)
  assert.match(bodies(".card-panel.conversations .conversation-avatar"), /position: relative; flex: none; width: 30px; height: 30px;/);
  assert.match(bodies(".card-panel.conversations .participant-row"), /--row-ground: var\(--card-ground\);.*--dot-ring: var\(--row-ground\)/);
  assert.match(bodies(".card-panel.conversations .participant-row[data-selected]"), /--row-ground: var\(--row-chosen, var\(--sv-accent-soft\)\); background: var\(--row-ground\)/);
  // Light: the chosen row is the selected tint, no edge (DESIGN-D), and the dot is ringed in it.
  assert.match(bodies(".call-card"), /--row-edge: transparent; --row-chosen: var\(--sv-selected\)/);
  assert.match(bodies(".call-card"), /--card-ground: rgb\(22 25 31 \/ 92%\);.*background: var\(--card-ground\)/);
});

// T41 (operator's screenshot of the rail): a card in the rail is just its creature, and the count is a badge on the heading's
// icon. The rail's rules are the desktop's (the rail media query); a phone has no rail.
test("in the rail a card is just its creature (its square fades), and the count is a badge on the heading's icon", () => {
  const at = css.indexOf("@media (min-width: 900px), (min-width: 560px) and (pointer: fine) { .conversation-sidebar[data-collapsed] { width: var(--sidebar-rail); }");
  assert.notEqual(at, -1, "the rail's media block");
  const rail = rules(css.slice(at, css.indexOf("@media (max-width: 559px)", at)));
  // The square fades with the card's frame (only the chosen row keeps a shape: its pill), on the card's own curve.
  assert.match(find(rail, ".conversation-sidebar[data-collapsed] .sidebar-rows .conversation-avatar[data-pop] .sv-avatar::before").body, /^ ?opacity: 0; ?$/);
  assert.match(find(outside, ".conversation-avatar[data-pop] .sv-avatar::before").body, /transition: opacity var\(--sv-dur-fast\) var\(--sv-ease\)/);
  // A row has no frame or ground of its own, open or in the rail: its dot is ringed in the column's (--side-bg, sunk a hair
  // below the room's canvas: styles/app.css "The room's composition"), the chosen one's in its fill.
  const row = find(outside, ".sidebar-rows .participant-row").body;
  assert.match(row, /--dot-ring: var\(--side-bg, var\(--sv-surface\)\)/);
  assert.match(row, /border: 1px solid transparent;/);
  assert.doesNotMatch(row, /background:|box-shadow: var/);
  assert.match(find(outside, ".sidebar-rows .participant-row[data-selected]").body, /--dot-ring: var\(--sv-selected\); background: var\(--sv-selected\)/);
  assert.match(find(outside, ".conversation-sidebar").body, /--side-bg: var\(--sv-bg-sunken\);/);
  // The badge waits unseen out of the rail, at the icon's corner (its start edge on the avatars' column); in the rail it is
  // shown, once the words have gone, popping on the snappy spring after its cubic fallback.
  const badge = find(outside, ".sidebar-heading .conversations-badge").body;
  assert.match(badge, /position: absolute; top: calc\(50% - 18px\); inset-inline-start: calc\(var\(--sidebar-lead-in\) \+ 3px\)/);
  assert.match(badge, /opacity: 0; scale: \.6/);
  const shown = find(rail, ".conversation-sidebar[data-collapsed] .sidebar-heading .conversations-badge").body;
  assert.match(shown, /opacity: 1; scale: 1;/);
  assert.match(shown, /scale var\(--sv-dur-base\) var\(--sv-ease-out\) var\(--sidebar-fade\);.*scale var\(--sv-spring-snappy-dur\) var\(--sv-spring-snappy\) var\(--sidebar-fade\)/);
  // The words and the count fade but stay in the page (the heading's name): no visibility: hidden for them.
  const words = find(rail, ".conversation-sidebar[data-collapsed] :is(.sidebar-title-text, .conversations-count)").body;
  assert.match(words, /opacity: 0/);
  assert.doesNotMatch(words, /visibility/);
  // Held still, the badge and the square come and go at once.
  assert.match(css, /:root\[data-motion="still"\] \.conversation-sidebar \.sidebar-heading \.conversations-badge, :root\[data-motion="still"\] \.conversation-sidebar \.sidebar-rows \.conversation-avatar\[data-pop\] \.sv-avatar::before \{ transition: none; \}/);
  // The ring is the Badge's own (after its appearances, so it wins over solid's none), not a shadow the room paints.
  const badgeCss = ui.slice(ui.indexOf(".ui-badge {"));
  assert.ok(badgeCss.indexOf(".ui-badge[data-ring]") > badgeCss.indexOf('.ui-badge[data-appearance="solid"]'), "the ring after solid");
  assert.match(ui, /\.ui-badge\[data-ring\], \[data-theme="dark"\] \.ui-badge\[data-ring\] \{ box-shadow: 0 0 0 2px var\(--dot-ring, var\(--sv-surface\)\); \}/);
  for (const rule of outside.filter((rule) => rule.selector.includes("conversations-badge"))) assert.doesNotMatch(rule.body, /box-shadow|background|color:/, rule.selector);
});

// S5 (T41's follow-up): the gear's dots set --dot-ring from a variable that read --dot-ring back, a loop that left their ring
// always the surface's colour. Each of the gear's marks (count, update, attention) is ringed by its own `ring`, in the
// --dot-ring its place names, inherited as it is.
test("the gear's marks are ringed in the ground behind the gear: nothing on them sets --dot-ring, the gear's places name it", () => {
  const highlights = rules(read("features/highlights/highlights.css")).filter((rule) => rule.selector.includes(".settings-notice"));
  assert.ok(highlights.length >= 3, "the gear's marks' rules");
  for (const rule of highlights) assert.doesNotMatch(rule.body, /--dot-ring|--new-ground/, rule.selector);
  for (const rule of outside.filter((rule) => rule.selector.includes(".settings-notice"))) assert.doesNotMatch(rule.body, /--dot-ring/, rule.selector);
  // Where a gear stands, its ground is named: the phone's header, the conversations' column.
  // (Each the ground it paints: the phone's header and the column, both sunk below the room's canvas.)
  assert.match(find(outside, ".room-header").body, /--dot-ring: var\(--sv-bg-sunken\);/);
  assert.match(find(outside, ".room-header").body, /background: var\(--sv-bg-sunken\);/);
  assert.match(find(outside, ".conversation-sidebar").body, /--dot-ring: var\(--side-bg\);/);
  assert.match(find(outside, ".conversation-sidebar").body, /background: var\(--side-bg\);/);
  // Every mark is the primitive's ringed one; the attention dot is not the Settings nav's (.settings-attention rings in
  // the surface, settings.css), which would take its ring from the dialog's sheet once that is loaded.
  const gear = fs.readFileSync(__dirname + "/../src/features/highlights/highlights.tsx", "utf8");
  const marks = gear.slice(gear.indexOf("export function GearNewMark"), gear.indexOf("/** The word \"New\""));
  assert.equal((marks.match(/ ring className="settings-notice"/g) || []).length, 3);
  assert.doesNotMatch(marks, /settings-attention/);
});
