import { test, expect } from "@playwright/test";

// sidevoice-web#642: the control that collapses and expands the conversations list is on screen and clickable, with the
// list open and collapsed, at a desktop's width and a compact window's (journeys page, dev server).
const JOURNEYS = "http://127.0.0.1:4174/voice/journeys.html";

/** The shot, in the state it names, at rest. The journeys page draws the app first and reaches the state by clicking the
 *  control a moment later (shots.ts), and the list then moves: measured before, it is the other state; during, neither. */
async function shot(page, state) {
  await page.goto(`${JOURNEYS}?shot=conversations-${state}&theme=light`);
  const list = page.locator("#conversations");
  if (state === "rail") await expect(list).toHaveAttribute("data-collapsed", /.*/);
  else await expect(list).not.toHaveAttribute("data-collapsed", /.*/);
  // The rail fades its words out as it collapses (room.css --sidebar-fade).
  await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation instanceof CSSTransition).map((animation) => animation.finished.catch(() => {}))));
}

for (const width of [1280, 720]) {
  for (const state of ["open", "rail"]) {
    test(`at ${width}px, list ${state}: the control is hit where it is drawn`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await shot(page, state);
      const toggle = page.locator("[data-conversations-toggle]");
      await expect(toggle).toHaveCount(1);
      const box = await toggle.boundingBox();
      expect(box).not.toBeNull();
      // Whatever stands at the control's centre is the control (nothing, a list or a scrim, covers it), and at least
      // 24px of it answers a pointer along its width.
      const hits = await page.evaluate(({ x, y, reach }) => {
        const control = document.querySelector("[data-conversations-toggle]");
        const at = (dx) => { const top = document.elementFromPoint(x + dx, y); return !!top && control.contains(top); };
        let width = 0;
        for (let dx = -reach; dx <= reach; dx++) if (at(dx)) width++;
        return { centre: at(0), width };
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2, reach: 40 });
      expect(hits.centre).toBe(true);
      expect(hits.width).toBeGreaterThanOrEqual(24);
      // Clicking it flips the list.
      const collapsed = await page.locator("#conversations").evaluate((el) => el.hasAttribute("data-collapsed"));
      await toggle.click();
      expect(await page.locator("#conversations").evaluate((el) => el.hasAttribute("data-collapsed"))).toBe(!collapsed);
    });
  }
}

// The rail mirrors the open list row by row (operator, 2026-11-30; T9): the brand band, the heading with its icon and
// count, each machine's row and its icon, each card and its creature, New conversation and the foot keep their top and
// height; only the words go.
test("every row of the rail stands where it stands in the open list", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const rows = async (state) => {
    await shot(page, state);
    return page.evaluate(() => {
      const pick = (selector) => [...document.querySelectorAll(selector)].map((el) => { const r = el.getBoundingClientRect(); return [r.top, r.height]; });
      return {
        band: pick(".sidebar-brand"), title: pick(".sidebar-head"), icon: pick(".sidebar-heading > svg"), count: pick(".sidebar-heading .conversations-count"),
        machines: pick(".sidebar-group-label"), machineIcons: pick(".sidebar-group-label svg"), cards: pick(".sidebar-rows .participant-row"),
        creatures: pick(".sidebar-rows .conversation-avatar"), add: pick(".sidebar-new"), foot: pick(".sidebar-foot > *"),
      };
    });
  };
  const open = await rows("open");
  const rail = await rows("rail");
  for (const [name, list] of Object.entries(open)) {
    expect(rail[name].length, name).toBe(list.length);
    list.forEach(([top, height], i) => {
      expect(Math.abs(rail[name][i][0] - top), `${name}[${i}] top`).toBeLessThanOrEqual(1);
      expect(Math.abs(rail[name][i][1] - height), `${name}[${i}] height`).toBeLessThanOrEqual(1);
    });
  }
});
