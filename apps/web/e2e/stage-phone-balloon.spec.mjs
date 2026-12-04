import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* On a phone the stage fills the screen in portrait: what is said on it (the agent's reply, the person's pill with Cancel
 * sending, its transcribing, what was sent) is the lower third (decided 2026-12-03): one box at the stage's foot, centred, inside
 * the tile, painted over the stage (over the creature where they meet: the creature is never moved or made smaller for it, and the
 * box never waits for the creature). The tooltips of the call bar and the header open beside their trigger, inside the viewport and
 * the safe areas. Measured in real browsers at the phone sizes (440 × 956, 390 × 844), light and dark; the desktop's
 * layout is left as it was (SCREENSHOTS=<dir> also writes the stage as a picture, for a review). */

const SHOTS = process.env.SCREENSHOTS;
const THREAD = "t1";
const REPLY = "I found the failing setting and fixed it. The tests pass now, and the change is in the working tree for you to look at.";
const conversation = { thread_id: THREAD, title: "sidevoice-web", available: true, reach: { state: "listening" }, harness: "claude-code" };
const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

/** What each state adds to the joined call, in the order it happens: one set of facts each, patched over the last. */
const draft = (key) => ({ segment: "u", thread: key, role: "user", text: "", name: "", time: Date.now(), session: "s1", seq: 1, draft: true });
const listening = (key) => ({ userLive: true, userTurn: { id: "u", segment: "u", thread: key }, pendingPhase: "listening", history: [draft(key)] });
const transcribing = (key) => ({ ...listening(key), pendingPhase: "transcribing" });
// What was heard, sent: the bars gone, the person's words in their place (PersonTurn's SentBubble, a moment on the stage).
const sent = (key) => ({ userLive: false, userTurn: null, pendingPhase: "", pendingText: "",
  history: [{ ...draft(key), segment: "u-sent", text: "Run the tests and tell me what fails.", draft: false, delivery: "delivered" }] });
const working = (key) => ({ harness: { [key]: true }, workingSince: { [key]: 0 }, now: 60_000 });
const STATES = {
  idle: [],
  listening: [listening],
  transcribing: [transcribing],
  sent: [listening, sent],
  speaking: [(key) => ({ botLive: true, karaokeState: { segment: "h-1", from: 0, to: 60 },
    history: [{ segment: "h-1", thread: key, role: "assistant", text: REPLY, name: "sidevoice-web", time: Date.now(), session: "s1", seq: 1, audio: "playing" }] })],
  working: [working],
  // The agent at its desk (or resting), the person's turn over it.
  "working-listening": [working, listening],
  "working-sent": [working, listening, sent],
};

/** The stage's framing settled: solved (the layer says so where the browser draws the creature) and no card's layer still
 *  easing down to stay clear of the creature (its animation over, the cards' boxes unchanged a moment). */
async function settled(page) {
  await page.locator(".stage-tile .stage-voice[data-framed]").waitFor({ timeout: 60_000 }).catch(() => {});
  let last = null;
  for (let i = 0, same = 0; i < 80 && same < 3; i++) {
    const now = await page.evaluate(() => {
      const layer = document.querySelector(".stage-tile .stage-voice");
      const easing = layer ? layer.getAnimations().filter((a) => a.effect?.target === layer).length : 0;
      return easing + "|" + [...(layer?.querySelectorAll(":scope > .vcap:not(.meas)") ?? [])].map((c) => { const r = c.getBoundingClientRect(); return Math.round(r.top) + "," + Math.round(r.left); }).join(";");
    });
    same = now === last ? same + 1 : 0; last = now;
    await page.waitForTimeout(300);
  }
}

async function onStage(page, theme, state) {
  await installHarness(page, { participants: { first: [conversation] } });
  // The call below is the page's own state, not a room's: the room would answer its binding poll (/api/presentation,
  // on the beat and after the pick) with no binding, and the page would take the call as ended by it and clear the
  // binding the balloon is drawn for, a moment after it was set. Nothing answers that poll here.
  await page.route((url) => url.pathname === "/api/presentation", (route) => route.abort());
  await page.goto("/voice/");
  await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = theme; }, theme);
  const narrow = await page.evaluate(() => matchMedia("(max-width: 899px)").matches);
  if (narrow) await page.getByRole("button", { name: /Choose a conversation/ }).first().click();
  await page.locator("#participants").getByText("sidevoice-web").first().click();
  await page.locator(".stage-tile[data-mood]").waitFor();
  await page.waitForFunction(() => !!window.sidevoiceUI?.store);
  // The call, joined, on the machine the conversation is on; then the state's own facts.
  const key = await page.evaluate(() => {
    const { store } = window.sidevoiceUI;
    const person = store.getState().facts.people.find((p) => p.thread_id === "t1");
    store.patch({ ws: { readyState: 1, send() {}, close() {}, addEventListener() {}, removeEventListener() {} },
      roomBinding: { thread_id: "t1", title: "sidevoice-web" }, sessionId: "s1", callNode: person.node, micEnabled: true, userLive: false, botLive: false,
      voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone: "live" } });
    return `${person.node}|t1`;
  });
  await page.evaluate((insets) => {
    for (const [side, px] of Object.entries(insets)) document.documentElement.style.setProperty(`--sv-inset-${side}`, `calc(${px}px + 0px)`);
  }, INSETS);
  for (const [i, facts] of STATES[state].entries()) {
    if (state.endsWith("sent") && i === STATES[state].length - 1) await settled(page);
    await page.evaluate((facts) => window.sidevoiceUI.store.patch(facts), facts(key));
    // The turns' hooks read each step as they render it (a sent turn is shown only after the bars were).
    await page.waitForTimeout(250);
  }
  // Where a state has one, its balloon is up before it is measured (a slow runner takes its time), and it pops in over
  // 460ms: measure it where it stands.
  if (state !== "idle" && state !== "working") await page.locator(".stage-tile .stage-voice > .vcap:not(.meas)").first().waitFor({ timeout: 10_000, state: "visible" });
  // What was sent shows PAGE_MS: measured as it lands, the framing having settled while the person spoke (above).
  if (state.endsWith("sent")) await page.waitForTimeout(300);
  else { await page.waitForTimeout(900); await settled(page); }
}

/** The boxes on the stage, in the page's own pixels, how many are held unseen, and the creature as drawn: its canvas's drawn
 *  pixels inside each box (none where the browser gives no WebGL), and its drawn rows. */

/** Whether this browser gives the page WebGL (the creature needs it; without it its fallback stands in). */
const webgl = (page) => page.evaluate(() => !!document.createElement("canvas").getContext("webgl"));

/** Each card seen, against the creature as drawn, from `facts` patched in until `ms` after the first card is seen (where the
 *  creature is drawn at all: the framing it waits for takes the time a software GL takes, and a card is held unseen until it
 *  is solved): whether the creature's canvas has anything drawn, its drawn pixels under the card, the gap from the card's top
 *  to the lowest drawn row above it, and whether the card is inside the tile (a card held unseen is skipped).
 *
 *  It is read in each frame the creature is drawn (a hook on the 2D canvas's drawImage, where the host blits it into the
 *  stage): the creature and the cards as they are in that same frame, and once more when it is over. What the page promises
 *  is that each frame drawn has the creature where the cards' animation has it. Read on every animation frame instead, a
 *  renderer in software (the CI's WebKit gives WebGL, and the page takes it for a GPU: it runs the creature live) shows its
 *  first frame of the new framing a few hundred ms after the card comes in, by the clock, and the card meets the creature as
 *  it stood until then: a limit of a slow renderer's first frame, not of the framing that is guarded here. */
const sampleTransition = (page, facts, ms) => page.evaluate(([facts, ms]) => new Promise((done) => {
  const out = [], t0 = performance.now();
  // From the first card seen, `ms` more; none seen by `CAP` (a card that never comes), or no canvas to read: `ms` from the patch.
  const CAP = 30_000;
  let first = null, canvas = false;
  const take = (cv, g) => {
    const t = performance.now() - t0, tile = document.querySelector(".stage-tile"), tr = tile.getBoundingClientRect(), inner = { top: tr.top + tile.clientTop, bottom: tr.top + tile.clientTop + tile.clientHeight };
    const vr = cv.getBoundingClientRect(), k = cv.width / vr.width, W = cv.width, H = cv.height, d = g.getImageData(0, 0, W, H).data;
    let drawn = false; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 16) { drawn = true; break; }
    for (const card of document.querySelectorAll(".stage-tile .stage-voice > .vcap:not(.meas)")) {
      const er = card.getBoundingClientRect(), style = getComputedStyle(card);
      if (!er.width || style.visibility === "hidden" || +style.opacity < 0.05) continue;
      const x0 = Math.max(0, Math.floor((er.left - vr.left) * k)), x1 = Math.min(W, Math.ceil((er.right - vr.left) * k)), y0 = Math.max(0, Math.floor((er.top - vr.top) * k)), y1 = Math.min(H, Math.ceil((er.bottom - vr.top) * k));
      let over = 0, low = -1;
      for (let y = 0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * W + x) * 4 + 3] > 16) { if (y >= y0) over++; else if (y > low) low = y; }
      out.push({ t: Math.round(t), drawn, over, gap: low < 0 ? null : (y0 - low) / k, inside: er.top >= inner.top - 0.5 && er.bottom <= inner.bottom + 0.5 });
      if (first === null) first = t;
    }
  };
  const blit = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (...args) {
    const result = blit.apply(this, args);
    if (this.canvas?.width && this.canvas.closest?.(".stage-agent")) take(this.canvas, this);
    return result;
  };
  window.sidevoiceUI.store.patch(facts);
  const frame = () => {
    const t = performance.now() - t0, cv = document.querySelector(".stage-agent canvas");
    if (cv?.width) canvas = true;
    // A creature held still is drawn once and no more: the card's first sight is told here too, not only by a frame drawn.
    if (first === null && [...document.querySelectorAll(".stage-tile .stage-voice > .vcap:not(.meas)")].some((card) => getComputedStyle(card).visibility !== "hidden")) first = t;
    if (first !== null ? t - first < ms : t < (canvas ? CAP : ms)) { requestAnimationFrame(frame); return; }
    CanvasRenderingContext2D.prototype.drawImage = blit;
    const g = cv?.width ? cv.getContext("2d") : null;
    if (g) take(cv, g);
    done(out);
  };
  requestAnimationFrame(frame);
}), [facts, ms]);

const measure = (page) => page.evaluate(() => {
  const box = (node) => { if (!node) return null; const { left, top, right, bottom, width, height } = node.getBoundingClientRect(); return width && height ? { left, top, right, bottom, width, height } : null; };
  const tile = document.querySelector(".stage-tile"), canvas = document.querySelector(".stage-agent canvas");
  // A card held (visibility hidden: it cannot be under the creature and inside the tile yet, or at all in a short tile) is unseen: it
  // covers nothing, and its box is not what a person sees.
  const cards = [...document.querySelectorAll(".stage-tile .stage-voice > .vcap:not(.meas)")].filter((node) => getComputedStyle(node).visibility !== "hidden")
    .map((node) => ({ kind: node.className, ...box(node) })).filter((b) => b.width);
  let drawn = null;
  const g = canvas?.width ? canvas.getContext("2d") : null;
  if (g) {
    const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, d = g.getImageData(0, 0, canvas.width, canvas.height).data, W = canvas.width;
    let any = 0; for (let i = 3; i < d.length; i += 64) if (d[i] > 16) { any = 1; break; }
    if (any) drawn = cards.map((c) => {
      const x0 = Math.max(0, Math.floor((c.left - r.left) * k)), x1 = Math.min(W, Math.ceil((c.right - r.left) * k)), y0 = Math.max(0, Math.floor((c.top - r.top) * k)), y1 = Math.min(canvas.height, Math.ceil((c.bottom - r.top) * k));
      let over = 0, low = -1;
      for (let y = 0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * W + x) * 4 + 3] > 16) { if (y >= y0) over++; else if (y > low) low = y; }
      return { over, gap: low < 0 ? null : (y0 - low) / k };
    });
  }
  let creature = null;
  if (g) {
    const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, W = canvas.width, H = canvas.height, d = g.getImageData(0, 0, W, H).data;
    let y0 = H, y1 = -1;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 16) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (y1 >= 0) creature = { top: r.top + y0 / k, bottom: r.top + y1 / k };
  }
  const held = [...document.querySelectorAll(".stage-tile .stage-voice > .vcap:not(.meas)")].filter((node) => getComputedStyle(node).visibility === "hidden").length;
  return { viewport: { width: innerWidth, height: innerHeight }, tile: box(tile), tileHeight: tile.clientHeight, balloons: cards, drawn, creature, held };
});

for (const [name, viewport] of [["440x956", { width: 440, height: 956 }], ["390x844", { width: 390, height: 844 }]]) {
  for (const theme of ["light", "dark"]) {
    test.describe(`${name} ${theme}`, () => {
      test.use({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

      for (const state of Object.keys(STATES)) {
        test(`${state}: the box stands at the stage's foot, centred and inside the tile, never held`, async ({ page }) => {
          await onStage(page, theme, state);
          if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}-${theme}-${state}.png`) }); }
          const m = await measure(page);
          if (state !== "idle" && state !== "working") expect(m.balloons.length, "a card is up").toBeGreaterThan(0);
          if (state.endsWith("sent")) expect(await page.locator(".stage-tile .stage-voice > .vcap.sent:not(.meas)").count(), "what was sent is on the stage").toBe(1);
          // The creature is drawn (where the browser gives WebGL); the box may stand over it.
          if (await webgl(page) && m.balloons.length) expect(m.drawn, "the creature is drawn").not.toBeNull();
          expect(m.held, "no box held for the creature").toBe(0);
          for (const balloon of m.balloons) {
            expect(Math.abs((balloon.left + balloon.right) / 2 - (m.tile.left + m.tile.right) / 2), "centred").toBeLessThanOrEqual(1.5);
            expect(balloon.bottom, "at the stage's foot").toBeGreaterThan(m.tile.top + m.tile.height * 0.6);
            expect(balloon.left, "inside the tile, left").toBeGreaterThanOrEqual(m.tile.left - 0.5);
            expect(balloon.right, "inside the tile, right").toBeLessThanOrEqual(m.tile.right + 0.5);
            expect(balloon.top, "inside the tile, top").toBeGreaterThanOrEqual(m.tile.top - 0.5);
            expect(balloon.bottom, `inside the tile, bottom ${JSON.stringify({ balloon, tile: m.tile })}`).toBeLessThanOrEqual(m.tile.bottom + 0.5);
          }
        });
      }

      test("the tooltips open beside their trigger, inside the screen and its safe areas", async ({ page }) => {
        await onStage(page, theme, "idle");
        // A phone with a keyboard (or a screen reader's focus) opens each control's tooltip as focus reaches it: walk the
        // page's tab order, from the header to the call bar, and measure each as it opens.
        await page.evaluate(() => document.activeElement?.blur());
        const vp = page.viewportSize();
        let opened = 0;
        for (let step = 0; step < 40; step++) {
          await page.keyboard.press("Tab");
          // The one opening: the one before it may still be fading out (data-state="closed" until its exit animation ends).
          const tip = page.locator(".ui-tooltip:not([data-state=closed])").first();
          if (!await tip.isVisible()) continue;
          const tipBox = await tip.boundingBox();
          const triggerBox = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
          opened++;
          if (SHOTS && opened <= 12) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}-${theme}-tooltip-${opened}.png`) }); }
          // Next to the trigger: its edge a few px off the trigger's on the side it opens along.
          const gapX = Math.max(0, triggerBox.x - (tipBox.x + tipBox.width), tipBox.x - (triggerBox.x + triggerBox.width));
          const gapY = Math.max(0, triggerBox.y - (tipBox.y + tipBox.height), tipBox.y - (triggerBox.y + triggerBox.height));
          const where = JSON.stringify({ tip: tipBox, trigger: triggerBox });
          expect(Math.max(gapX, gapY), `next to its trigger ${where}`).toBeLessThanOrEqual(16);
          expect(tipBox.x, `left safe area ${where}`).toBeGreaterThanOrEqual(INSETS.left - 0.5);
          expect(tipBox.x + tipBox.width, `right safe area ${where}`).toBeLessThanOrEqual(vp.width - INSETS.right + 0.5);
          expect(tipBox.y, `top safe area (under the status bar) ${where}`).toBeGreaterThanOrEqual(INSETS.top - 0.5);
          expect(tipBox.y + tipBox.height, `bottom safe area (over the home indicator) ${where}`).toBeLessThanOrEqual(vp.height - INSETS.bottom + 0.5);
        }
        expect(opened, "tooltips opened as focus walked the page").toBeGreaterThan(3);
      });
    });
  }
}

/* A phone on its side (844 × 390: a tile far wider than tall). The design reference has no landscape phone: the tile takes
 * the desktop's framing (StageVoice), so the creature stays on the stage; the box at its foot, over it where they meet. */
test.describe("844x390 landscape", () => {
  test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  for (const state of ["idle", "speaking", "listening"]) {
    test(`${state}: the creature stays on the stage and the box inside the tile`, async ({ page }) => {
      await onStage(page, "light", state);
      const m = await measure(page);
      if (await webgl(page)) {
        expect(m.creature, "the creature is drawn").not.toBeNull();
        expect(m.creature.top, "its top on the stage").toBeGreaterThanOrEqual(m.tile.top - 0.5);
        expect(m.creature.bottom, "its foot on the stage").toBeLessThanOrEqual(m.tile.bottom + 0.5);
      }
      expect(m.held, "no box held for the creature").toBe(0);
      for (const balloon of m.balloons) expect(balloon.bottom, "inside the tile").toBeLessThanOrEqual(m.tile.bottom + 0.5);
    });
  }
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  for (const state of ["listening", "transcribing", "sent", "working-listening"]) {
    test(`${state}: the person's box is centred at the stage's foot, and the agent's box does not move`, async ({ page }) => {
      await onStage(page, "light", state);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `1280x800-light-${state}.png`) }); }
      const m = await measure(page);
      expect(m.balloons.length).toBe(1);
      const [card] = m.balloons;
      // Centred on the tile, at its foot (the lower third).
      expect(Math.abs((card.left + card.right) / 2 - (m.tile.left + m.tile.right) / 2), JSON.stringify({ card, tile: m.tile })).toBeLessThanOrEqual(1.5);
      expect(card.bottom, "inside the tile").toBeLessThanOrEqual(m.tile.bottom + 0.5);
      expect(card.bottom, "at the stage's foot").toBeGreaterThan(m.tile.top + m.tile.height * 0.75);
      expect(m.held, "not held for the creature").toBe(0);
      // The stage's framing moves the creature by its camera: its box never moves.
      const agent = await page.evaluate(() => getComputedStyle(document.querySelector(".stage-agent")).translate);
      expect(["none", "0px", "0px 0px"]).toContain(agent);
    });
  }

  // The first box after rest comes in at once, inside the tile in every frame, and the creature is never reframed for it: its drawn
  // rows where they were at rest (a few px of its own breathing and pose), from the box's first visible frame on.
  for (const state of ["speaking", "listening"]) {
    test(`the first box after rest (${state}) comes at once and the creature is not reframed for it`, async ({ page }) => {
      test.setTimeout(90_000);
      await onStage(page, "light", "idle");
      await settled(page);
      const rest = (await measure(page)).creature;
      const key = await page.evaluate(() => { const person = window.sidevoiceUI.store.getState().facts.people.find((p) => p.thread_id === "t1"); return `${person.node}|t1`; });
      const samples = await sampleTransition(page, STATES[state].at(-1)(key), 2500);
      const tileHeight = await page.evaluate(() => document.querySelector(".stage-tile").clientHeight);
      const drawn = await webgl(page);
      if (drawn) expect(samples.length, "the card seen over the creature's canvas").toBeGreaterThan(0);
      // What a failure shows: each frame's time, gap and pixels under the card, from the card's first visible frame.
      const trail = samples.map((s) => `${s.t}:${s.gap == null ? "-" : s.gap.toFixed(1)}/${s.over}`).join(" ");
      for (const s of samples) {
        if (drawn) expect(s.drawn, `${s.t} ms: the creature is drawn`).toBe(true);
        expect(s.inside, `${s.t} ms: the box inside the tile (ms:gap/pixels ${trail})`).toBe(true);
      }
      // Not reframed: no step back (its height kept within its own breathing and the turn's pose), its middle where it stood.
      const after = (await measure(page)).creature;
      if (drawn && rest && after) {
        const height = (b) => b.bottom - b.top, middle = (b) => (b.top + b.bottom) / 2;
        expect(Math.abs(height(after) - height(rest)), `its drawn height ${JSON.stringify({ rest, after })}`).toBeLessThanOrEqual(Math.max(8, tileHeight * 0.04));
        expect(Math.abs(middle(after) - middle(rest)), `its middle ${JSON.stringify({ rest, after })}`).toBeLessThanOrEqual(Math.max(8, tileHeight * 0.04));
      }
    });
  }
});
