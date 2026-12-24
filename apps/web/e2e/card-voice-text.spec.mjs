import { expect, test } from "@playwright/test";
import { holdReply, openCard } from "./motion-states.mjs";

// Each case opens the room, then the card, two page loads that a software GL and a busy runner take their time over (the first
// case of a worker, cold, has run past the 30 s default). The checks themselves wait on what they read.
test.describe.configure({ timeout: 90_000 });

/* The floating card's voice text is the call screen's words, in its type, on the transcript's bubbles for a ground (the bubbles' tokens,
 * ui/styles/tokens.css), docked over or
 * under the title card and the avatar, in a real browser where the layout is laid out. Its look is read off the page as
 * computed (fill, ink, border, corners, the display face, in both themes); where it docks is measured against the
 * card or the creature, toward the screen's middle (`place`); and what the window can show of it (its shadow) stays inside the
 * margin the window leaves round the card. Timing, paging and the person's turn are the stage's own components, covered where
 * they live (PagedText, PersonTurn, formats.test.tsx). */

/** The transcript's bubbles, as computed: opaque fills, no visible edge, 16px corners and the one at the foot on the speaker's side 6px. The
 *  words in the call screen's inks: the agent's the text's, the person's the accent's. */
const EDGE = "rgba(0, 0, 0, 0)";
const AGENT = {
  light: { fill: "rgb(252, 252, 254)", ink: "rgb(33, 32, 44)", border: EDGE, corners: "16px 16px 16px 6px" },
  dark: { fill: "rgb(15, 15, 17)", ink: "rgb(250, 250, 250)", border: EDGE, corners: "16px 16px 16px 6px" },
};
const PERSON = {
  light: { fill: "rgb(234, 231, 246)", ink: "rgb(91, 61, 181)", border: EDGE, corners: "16px 16px 6px" },
  dark: { fill: "rgb(43, 38, 69)", ink: "rgb(201, 188, 247)", border: EDGE, corners: "16px 16px 6px" },
};
/** The pill's drawing and its ×: the accent's text ink. The words to come of a reply: the quiet ink. */
const DRAWING = { light: "rgb(91, 61, 181)", dark: "rgb(201, 188, 247)" };
const QUIET = { light: "rgb(101, 98, 116)", dark: "rgb(147, 147, 156)" };
const paint = (locator) => locator.evaluate((node) => {
  const style = getComputedStyle(node);
  return { fill: style.backgroundColor, ink: style.color, border: style.borderTopColor, corners: style.borderRadius };
});
/** The window's margin round the card, for its shadow (card-shell.tsx CARD_MARGIN). */
const MARGIN = 12;

const theme = (page, name) => page.evaluate((name) => document.documentElement.setAttribute("data-theme", name), name);
/** The card is told where it sits on the screen: the app relays it (CallControlsState.place). */
const placed = (page, place) => page.evaluate((place) => window.__cardListener({ ...window.__cardState, place }), place);

/** The boxes once the card's pop-in is over (it overshoots: a box measured mid-pop is not its own). */
const boxes = (page) => page.evaluate(async () => {
  await Promise.all(document.getAnimations().filter((animation) => animation.effect?.target?.matches?.(".vcap")).map((animation) => animation.finished.catch(() => {})));
  const rect = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const card = document.querySelector(".docked-voice .vcap:not([data-leaving])");
  return { card: rect(card), column: rect(document.querySelector(".docked-voice")), window: rect(document.querySelector(".floating-card")),
    title: rect(document.querySelector(".title-card")), figure: rect(document.querySelector(".avatar-figure")), root: rect(document.getElementById("root")) };
});

for (const format of ["card"]) {
  for (const name of ["light", "dark"]) {
    test(`${format}, ${name}: the reply is the transcript's bubble, not a balloon nor plain lines`, async ({ context }) => {
      const page = await openCard(context, { state: "agent-speaking", format, size: "m" });
      await theme(page, name);
      const card = page.locator(".docked-voice .vcap.agent");
      await expect(card).toBeVisible();
      await page.evaluate(() => document.fonts.load('500 18px "DM Sans"'));
      // No old voice text left on the card.
      await expect(page.locator(".caption-line, .card-captions-lines")).toHaveCount(0);
      const look = await card.evaluate((node) => {
        const style = getComputedStyle(node), words = node.querySelector(".lit-base");
        return { family: style.fontFamily, weight: style.fontWeight, size: style.fontSize, line: style.lineHeight,
          quiet: getComputedStyle(words).color, loaded: document.fonts.check('500 18px "DM Sans"'), shadow: style.boxShadow };
      });
      expect(await paint(card)).toEqual(AGENT[name]);
      expect(look).toMatchObject({ weight: "500", size: "18px", line: "25px", quiet: QUIET[name], loaded: true });
      expect(look.family).toMatch(/^"?DM Sans"?,/);
      // Its shadow ends inside the window's margin, or the window's edge cuts it into a line (desktop#159).
      const [, , offset, blur] = look.shadow.match(/(-?\d+)px\s+(-?\d+)px\s+(\d+)px/) ?? [];
      expect(Number(offset) + Number(blur)).toBeLessThanOrEqual(MARGIN);
      expect(Number(blur)).toBeLessThanOrEqual(MARGIN);
    });
  }
}

// The avatar wears the lower third (decided 2026-12-04): two lines in the same bubble, in either theme.
for (const name of ["light", "dark"]) {
  test(`avatar, ${name}: the reply is the lower third — the transcript's bubble, two lines, no balloon`, async ({ context }) => {
    const page = await openCard(context, { state: "agent-speaking", format: "avatar", size: "m" });
    await theme(page, name);
    const card = page.locator(".avatar-voice.stage-voice[data-look=lower-third] > .vcap.agent");
    await expect(card).toBeVisible();
    await page.evaluate(() => document.fonts.load('500 18px "DM Sans"'));
    await expect(page.locator(".caption-line, .card-captions-lines")).toHaveCount(0);
    const look = await card.evaluate((node) => {
      const style = getComputedStyle(node), words = node.querySelector(".lit-base");
      return { weight: style.fontWeight, size: style.fontSize,
        quiet: getComputedStyle(words).color, lines: node.querySelector(".paged-text")?.style.getPropertyValue("--paged-lines"), shadow: style.boxShadow };
    });
    expect(await paint(card)).toEqual(AGENT[name]);
    expect(look).toMatchObject({ weight: "500", size: "18px", quiet: QUIET[name], lines: "2" });
    const [, , offset, blur] = look.shadow.match(/(-?\d+)px\s+(-?\d+)px\s+(\d+)px/) ?? [];
    expect(Number(offset) + Number(blur)).toBeLessThanOrEqual(MARGIN);
  });
}

test("title card: the reply's card is as wide as the card, after it toward the screen's middle (under in the upper half, over in the lower)", async ({ context }) => {
  const page = await openCard(context, { state: "agent-speaking", format: "card", size: "m" });
  await expect(page.locator(".docked-voice .vcap.agent")).toBeVisible();
  const down = await boxes(page);
  expect(down.card.width).toBeCloseTo(down.title.width, 0);
  expect(down.card.left).toBeCloseTo(down.title.left, 0);
  // Under it, a gap of the window's own (8px), and inside the window.
  expect(down.card.top - down.title.bottom).toBeGreaterThan(0);
  expect(down.card.top - down.title.bottom).toBeLessThanOrEqual(12);
  expect(down.card.bottom).toBeLessThanOrEqual(down.window.bottom + 0.5);
  await placed(page, { vertical: "lower", horizontal: "left" });
  await expect(page.locator(".floating-card")).toHaveAttribute("data-open", "up");
  const up = await boxes(page);
  expect(up.card.bottom).toBeLessThanOrEqual(up.title.top);
  expect(up.title.top - up.card.bottom).toBeLessThanOrEqual(12);
  expect(up.card.top).toBeGreaterThanOrEqual(up.window.top - 0.5);
});

test("avatar: the reply's card hangs under the creature in the upper half, over it in the lower, never over its box", async ({ context }) => {
  const page = await openCard(context, { state: "agent-speaking", format: "avatar", size: "m" });
  await expect(page.locator(".docked-voice .vcap.agent")).toBeVisible();
  const down = await boxes(page);
  expect(down.card.top).toBeGreaterThanOrEqual(down.figure.bottom);
  expect(down.card.bottom).toBeLessThanOrEqual(down.window.bottom + 0.5);
  // The lower third's box, the avatar's column wide (300px at this size), centred on the creature (R13; card-voice-centre.spec.mjs
  // covers the screen's edges).
  expect(down.card.width).toBeLessThanOrEqual(300 + 0.5);
  expect(down.card.left + down.card.width / 2).toBeCloseTo(down.figure.left + down.figure.width / 2, 0);
  await placed(page, { vertical: "lower", horizontal: "left" });
  await expect(page.locator(".floating-card")).toHaveAttribute("data-open", "up");
  const up = await boxes(page);
  expect(up.card.bottom).toBeLessThanOrEqual(up.figure.top);
  expect(up.card.left + up.card.width / 2).toBeCloseTo(up.figure.left + up.figure.width / 2, 0);
  // The creature is the same size wherever the card is.
  expect(up.figure.width).toBeCloseTo(down.figure.width, 0);
});

for (const format of ["card", "avatar"]) {
  test(`${format}: the person's turn is the stage's pill, and transcribing is its lines blinking, with no word, with the × to take it back`, async ({ context }) => {
    const speaking = await openCard(context, { state: "person-speaking", format, size: "m" });
    const pill = speaking.locator(".docked-voice .vcap.person.pill");
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute("data-phase", "listening");
    await expect(pill.getByRole("button", { name: "Cancel sending" })).toBeVisible();
    for (const name of ["light", "dark"]) {
      await theme(speaking, name);
      // Its ink crossfades (--sv-dur-swap): polled until it is the theme's.
      await expect.poll(() => paint(pill)).toEqual(PERSON[name]);
      await expect(pill.locator(".turn-mark")).toHaveCSS("color", DRAWING[name]);
    }
    // Transcribing: the lines are marked and announced once, there is no visible word, and the × stays.
    const transcribing = await openCard(context, { state: "transcribing", format, size: "m" });
    const turn = transcribing.locator(".docked-voice .vcap.person.pill");
    await expect(turn).toHaveAttribute("data-phase", "transcribing");
    await expect(turn.locator("[data-phase=transcribing]")).toHaveCount(1);
    // One live announcer, hidden, with the text; the lines are labelled, not live.
    await expect(turn.getByRole("status")).toHaveCount(1);
    await expect(turn.getByRole("status")).toHaveText("Transcribing what you said");
    // Visually hidden: a 1px box. WebKit can measure it a hair over 1 (1.0014 seen in CI), so allow subpixel rounding.
    expect(await turn.getByRole("status").evaluate((node) => node.getBoundingClientRect().width)).toBeLessThan(1.5);
    await expect(turn.getByRole("img", { name: "Transcribing what you said" })).toHaveCount(1);
    // Its five lines lie down as text and blink one after the other: each line's own animation runs, on its opacity alone (no layout).
    await expect(turn.locator(".turn-mark[data-lying] .turn-line")).toHaveCount(5);
    const blink = await turn.locator(".turn-line").evaluateAll((nodes) => nodes.map((node) => {
      const [animation] = node.getAnimations();
      const frames = animation.effect.getKeyframes();
      return { name: animation.animationName, state: animation.playState,
        props: [...new Set(frames.flatMap((frame) => Object.keys(frame)))].filter((key) => !["offset", "easing", "composite", "computedOffset"].includes(key)),
        lowestOpacity: Math.min(...frames.map((frame) => Number(frame.opacity))) };
    }));
    for (const line of blink) expect(line).toEqual({ name: "turn-line-blink", state: "running", props: ["opacity"], lowestOpacity: 0.32 });
    await expect(turn.getByRole("button", { name: "Cancel sending" })).toBeVisible();
  });
}

/* The docked cards share one cell of their column, so a card's height must be its own: the person's pill (round, then) stretched to
 * the three lines of the reply it cut in on, which is still there lifting away, was a circle (seen in the desktop app, 2026-11-12). Read
 * with a card three lines tall beside the pill, in the cell's one place, and then at the end of the real turn: the reply it cut in on is
 * gone, and the column is the pill's own size, so the pill sits where the creature or the card puts it, not in the reply's width. */
/** The person's turn opens over the reply on the card, as the app relays the room's facts. */
const speakOver = (page) => page.evaluate(() => {
  const call = window.__cardState.call, facts = call.facts, reply = facts.history[facts.history.length - 1];
  window.__cardState = { ...window.__cardState, call: { ...call, facts: { ...facts, userLive: true, userTurn: { id: "u1", segment: "turn:u1", thread: reply.thread }, pendingPhase: "listening" } } };
  window.__cardListener(window.__cardState);
});

for (const format of ["card", "avatar"]) {
  test(`${format}: the person's pill is a pill whatever card shares its cell, and the reply it cut in on leaves the column`, async ({ context }) => {
    const page = await openCard(context, { state: "agent-speaking", format, size: "m" });
    await holdReply(page);
    const reply = page.locator(".docked-voice .vcap.agent");
    await expect(reply).toHaveCount(1);
    await speakOver(page);
    const pill = page.locator(".docked-voice .vcap.person.pill");
    await expect(pill).toBeVisible();
    // The reply lifts away (SENT_LEAVING_MS) and is gone: only the pill is left in the column, which is as tall as it.
    await expect(reply).toHaveCount(0);
    const { column, mine } = await page.evaluate(() => {
      const node = document.querySelector(".docked-voice .vcap.person.pill"), box = document.querySelector(".docked-voice").getBoundingClientRect();
      return { column: { width: box.width, height: box.height }, mine: { width: node.offsetWidth, height: node.offsetHeight } };
    });
    // As tall as one line of a message, and wider than that.
    expect(mine.height).toBeLessThan(mine.width * .6);
    expect(column.height).toBeCloseTo(mine.height, 0);
    if (format === "avatar") expect(column.width).toBeCloseTo(mine.width, 0);
    // A taller card in the same cell (the leaving reply's three lines): the pill keeps its own height.
    const beside = await page.evaluate(() => {
      const node = document.querySelector(".docked-voice .vcap.person.pill"), tall = document.createElement("div");
      tall.className = "vcap agent chat-bubble";
      tall.style.cssText = "height: 96px; visibility: hidden";
      node.parentElement.append(tall);
      const height = node.offsetHeight;
      tall.remove();
      return height;
    });
    expect(beside).toBe(mine.height);
  });
}

test.describe("reduced motion", () => {
test.use({ reducedMotion: "reduce" });
test("the transcribing pill's lines lie still, not animated", async ({ context }) => {
  const page = await openCard(context, { state: "transcribing", format: "card", size: "m" });
  const mark = page.locator(".docked-voice .vcap.person.pill .turn-mark .ui-swap-face[data-shown]");
  await expect(mark.locator(".turn-line")).toHaveCount(5);
  const read = () => mark.evaluate((node) => ({ animations: node.getAnimations({ subtree: true }).length,
    at: [...node.querySelectorAll(".turn-line > span")].map((part) => part.style.transform).join(" ") }));
  const first = await read();
  expect(first.animations).toBe(0);
  await page.waitForTimeout(400);
  expect(await read()).toEqual(first);
});
});

test("the picture-in-picture writes what is said on its page, under the creature, as the call screen does", async ({ context }) => {
  const page = await openCard(context, { state: "agent-speaking", format: "pip", size: "m" });
  await expect(page.locator(".picture-card .stage-captions .vcap.agent")).toBeVisible();
  await expect(page.locator(".docked-voice")).toHaveCount(0);
});
