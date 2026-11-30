import { test, expect } from "@playwright/test";

// sidevoice-web#642: the control that collapses and expands the conversations list is on screen and clickable, in every
// placement, with the list open and collapsed, at a desktop's width and a compact window's (journeys page, dev server).
const JOURNEYS = "http://127.0.0.1:4174/voice/journeys.html";
const PLACES = ["swap", "mark", "edge"];
const BRANDS = ["current", "large", "lockup"];

for (const width of [1280, 720]) {
  for (const place of PLACES) {
    for (const state of ["open", "rail"]) {
      test(`${place} at ${width}px, list ${state}: the control is hit where it is drawn`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${JOURNEYS}?shot=conversations-${state}-${place}&theme=light`);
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
}

// The rail mirrors the open list row by row (operator, 2026-11-30): the brand band, the title row and its chip, each
// machine's row and its icon, each card and its creature, and the foot keep their top and height; only the words go.
for (const place of PLACES) {
  for (const brand of BRANDS) {
    test(`${place}, brand ${brand}: every row of the rail stands where it stands in the open list`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const rows = async (state) => {
        await page.goto(`${JOURNEYS}?shot=conversations-${state}-${place}&theme=light&variants=${encodeURIComponent(JSON.stringify({ sidebarBrand: brand }))}`);
        await expect(page.locator("#conversations")).toHaveAttribute("data-brand", brand);
        await page.waitForTimeout(400); // the width's transition
        return page.evaluate(() => {
          const pick = (selector) => [...document.querySelectorAll(selector)].map((el) => { const r = el.getBoundingClientRect(); return [r.top, r.height]; });
          return {
            band: pick(".sidebar-brand"), title: pick(".sidebar-head"), chip: pick(".sidebar-head .conversations-chip"),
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
  }
}
