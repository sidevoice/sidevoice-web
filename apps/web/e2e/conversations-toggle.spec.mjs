import { test, expect } from "@playwright/test";

// sidevoice-web#642: the control that collapses and expands the conversations list is on screen and clickable, in every
// placement, with the list open and collapsed, at a desktop's width and a compact window's (journeys page, dev server).
const JOURNEYS = "http://127.0.0.1:4174/voice/journeys.html";

for (const width of [1280, 720]) {
  for (const place of ["head", "edge", "stage", "foot", "logo"]) {
    for (const state of ["open", "rail"]) {
      test(`${place} at ${width}px, list ${state}: the control is hit where it is drawn`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${JOURNEYS}?shot=conversations-${state}-${place}&theme=light`);
        const toggle = page.locator("[data-conversations-toggle]");
        await expect(toggle).toHaveCount(1);
        const box = await toggle.boundingBox();
        expect(box).not.toBeNull();
        // Whatever stands at the control's centre is the control (nothing, a list or a scrim, covers it), and at least
        // 24px of it, a slim tab included, answers a pointer along its width.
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
}
