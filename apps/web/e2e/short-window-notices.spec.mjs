import { expect, test } from "@playwright/test";

/* A short, wide window stands the room's notices beside the creature (features/call/call-view.css, max-height 500px). The creature's
 * box once asked those rows for its own height, and the notices were left 0–4px: a blocked microphone, a failure and an update were
 * in the page and nobody could see them. Measured on the journeys page (the real app in a seeded call, dev server). */
const JOURNEYS = "http://127.0.0.1:4174/voice/journeys.html";

for (const [width, height] of [[1280, 500], [1100, 450]]) {
  for (const shot of ["u-several", "cr-failure"]) {
    test(`a ${width}×${height} window shows its first notice whole (${shot})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${JOURNEYS}?shot=${shot}&theme=light`);
      const notice = page.locator(".room-notices .ui-alert").first();
      await notice.waitFor();
      await expect.poll(() => notice.evaluate((node) => {
        const own = node.getBoundingClientRect(), row = node.closest(".room-notices").getBoundingClientRect();
        return own.height > 30 && own.top >= row.top - 1 && own.bottom <= row.bottom + 1;
      })).toBe(true);
    });
  }
}
