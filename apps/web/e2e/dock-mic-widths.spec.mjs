import { expect, test } from "@playwright/test";

/* The microphone's group on the room's bar (decided, operator 2026-12-03: A, the small caret before the microphone, and the meter;
 * features/call/call-view.css "the microphone's group on the room's bar"): the group and the dock keep one width at every moment —
 * quiet, speaking (loud and soft), the pointer on the caret, the caret with the keyboard's focus, its panel open, muted, the
 * microphone silent — the caret's and the microphone's boxes (their hit areas) stay theirs and never under 24px, and the group is
 * about as wide as the call's button beside it. Measured as drawn (the journeys page: the real app in a seeded call, dev server), on
 * a desktop and on a phone (a coarse pointer). The CSS guard (test/dock-mic-css.test.cjs) holds the rules; this holds the boxes. */
const JOURNEYS = "http://127.0.0.1:4174/voice/journeys.html";

const box = (page) => page.evaluate(() => {
  const size = (node) => { const { width, height } = node.getBoundingClientRect(); return { width: Math.round(width * 100) / 100, height: Math.round(height * 100) / 100 }; };
  const pill = document.getElementById("mic-control");
  return { group: size(pill).width, dock: size(document.querySelector("#call-controls .call-actions")).width, call: size(document.getElementById("connect")).width,
    caret: size(pill.querySelector(".audio-devices-toggle")), mic: size(document.getElementById("mute")), meter: size(pill.querySelector(".mic-meter")),
    coarse: matchMedia("(pointer: coarse)").matches };
});
const patch = (page, facts) => page.evaluate((next) => window.__journeyStore.patch(next), facts);
const level = (page, value) => page.evaluate((v) => document.getElementById("mic-control").style.setProperty("--mic-level", String(v)), value);
const LIVE = { listening: "listening", recognising: 0, playback: "idle", microphone: "live" };
/** Lets the colours' and the chevron's transitions settle (the motion tokens' fast duration, 120ms). */
const settle = (page) => page.waitForTimeout(260);

for (const [where, device] of [["desktop", { viewport: { width: 1280, height: 860 } }], ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  test.describe(where, () => {
    test.use(device);
    test("the microphone's group and the dock never change width, and the group is about the call's button's", async ({ page }) => {
      await page.goto(`${JOURNEYS}?shot=listening&theme=light`);
      await page.locator("#mic-control .mic-meter").waitFor();
      await patch(page, { micEnabled: true, voiceState: LIVE, userLive: false });
      const states = {};
      await level(page, 0.02); await settle(page);
      states.quiet = await box(page);
      await patch(page, { userLive: true });
      await level(page, 0.9); await settle(page);
      states.loud = await box(page);
      await level(page, 0.15); await settle(page);
      states.soft = await box(page);
      const caret = page.locator("#mic-control .audio-devices-toggle");
      if (where === "desktop") {
        // Resting on the caret (measured before the panel's rest opens it, then open by the pointer).
        await caret.hover();
        states.hover = await box(page);
        await page.locator("#audio-devices").waitFor(); await settle(page);
        states.hoverOpen = await box(page);
        await page.mouse.move(0, 0); await page.locator("#audio-devices").waitFor({ state: "detached" });
        await page.locator("#mute").hover(); await settle(page);
        states.micHover = await box(page);
        await page.mouse.move(0, 0);
      }
      await page.keyboard.press("Shift"); await caret.focus(); await settle(page);
      states.focus = await box(page);
      await page.keyboard.press("ArrowUp"); await page.locator("#audio-devices").waitFor(); await settle(page);
      states.open = await box(page);
      await page.keyboard.press("Escape"); await page.locator("#audio-devices").waitFor({ state: "detached" });
      await page.locator("#mute").focus(); await settle(page);
      states.micFocus = await box(page);
      await page.locator("#mute").blur();
      await patch(page, { userLive: false }); await level(page, 0.02); await settle(page);
      states.quietAgain = await box(page);
      // Held to talk while muted: the hold opens the microphone (its green ring), the group as ever.
      await patch(page, { micEnabled: true, holding: true, userLive: true }); await level(page, 0.7); await settle(page);
      states.held = await box(page);
      await patch(page, { holding: false, userLive: false });
      await patch(page, { micEnabled: false }); await settle(page);
      states.muted = await box(page);
      await patch(page, { micEnabled: true, voiceState: { ...LIVE, microphone: "muted" } }); await settle(page);
      states.silent = await box(page);

      const first = states.quiet;
      for (const [state, now] of Object.entries(states)) {
        expect(now.group, `${state}: the group`).toBe(first.group);
        expect(now.dock, `${state}: the dock`).toBe(first.dock);
        expect(now.caret, `${state}: the caret's box`).toEqual(first.caret);
        expect(now.mic, `${state}: the microphone's box`).toEqual(first.mic);
        expect(now.meter, `${state}: the meter`).toEqual(first.meter);
      }
      // The group is the caret and the microphone, nothing more; each a hit area of 24px and more both ways.
      expect(first.group).toBe(Math.round((first.caret.width + first.mic.width) * 100) / 100);
      for (const part of [first.caret, first.mic]) expect(Math.min(part.width, part.height)).toBeGreaterThanOrEqual(24);
      // The caret's touch size where the pointer is coarse (the phone here), 24px otherwise.
      expect(first.caret.width).toBe(first.coarse ? 28 : 24);
      expect(first.coarse).toBe(where === "phone");
      expect(first.meter).toEqual({ width: 4, height: 20 });
      // About the call's button's width: on a desktop within 4px of it; on a phone the caret's touch size and the call's 8px more
      // leave the group 14px wider than the call (66 vs 52 at 360px, 71 vs 57 at 390px): never more.
      if (where === "desktop") expect(Math.abs(first.group - first.call)).toBeLessThanOrEqual(4);
      else expect(first.group - first.call).toBeLessThanOrEqual(14);
    });
  });
}
