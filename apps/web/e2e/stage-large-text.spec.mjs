import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* The stage at a large text setting, with an agent that can't receive and says why: its box and the title grow with the setting, and
 * neither the call bar nor the creature's place is covered; on a phone on its side, with a notice of the room's in the same column too. */

const conversation = { thread_id: "t1", title: "sidevoice-web", available: true, harness: "claude-code",
  reach: { state: "holding", detail: "Codex is waiting for an approval in its terminal and cannot take a message.", remedy: "Answer it there, or start it with approvals off, then speak again." } };

const measure = (page) => page.evaluate(() => {
  const box = (selector) => { const { left, right, top, bottom, height } = document.querySelector(selector).getBoundingClientRect(); return { left, right, top, bottom, height }; };
  return { title: box(".stage-title h2"), band: box(".stage-band"), held: box(".stage-holding"), tile: box(".stage-slot .stage-tile"), bar: box("#call-controls .call-actions"),
    size: parseFloat(getComputedStyle(document.querySelector(".stage-title")).fontSize) };
});

for (const [width, height] of [[390, 844], [844, 390], [667, 375], [1440, 900]]) {
  const side = height <= 500;
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 900, isMobile: width < 900 });
    test("the held box is clear of the call bar and the creature, and the title is whole", async ({ page }) => {
      await installHarness(page, { participants: { first: [conversation] } });
      await page.goto("/voice/");
      if (width < 900) await page.locator(".stage-choose").first().click();
      await page.locator("#participants").getByText("sidevoice-web").first().click();
      await page.locator(".stage-holding").waitFor();
      const sizes = [];
      for (const scale of [1, 1.35, 2]) {
        for (const notice of side ? [null, "b2"] : [null]) {
          await page.evaluate(([value, webUpdate]) => { document.documentElement.style.setProperty("--sv-text-scale", value); window.sidevoiceUI.store.patch({ webUpdate }); }, [String(scale), notice]);
          if (notice) await page.locator(".update-notice").waitFor();
          await page.waitForTimeout(500);
          const m = await measure(page), at = `at ${scale}${notice ? ", with a notice" : ""}`;
          if (!notice) sizes.push(m.size);
          expect(m.held.bottom, `the box ends over the bar ${at}`).toBeLessThanOrEqual(m.bar.top + 1);
          expect(m.title.top, `the title starts in its band ${at}`).toBeGreaterThanOrEqual(m.band.top);
          expect(m.held.top, `the box starts under the title ${at}`).toBeGreaterThanOrEqual(m.title.bottom);
          if (side) expect(m.held.left, `the box is beside the creature ${at}`).toBeGreaterThanOrEqual(m.tile.right);
          // The creature stands in the lower part of its tile: the box keeps to the air over it.
          else expect(m.held.bottom, `the box is over the creature's head ${at}`).toBeLessThanOrEqual(m.tile.top + m.tile.height * .4);
        }
      }
      expect(sizes[1], "the title grows with the setting").toBeGreaterThan(sizes[0]);
    });
  });
}
