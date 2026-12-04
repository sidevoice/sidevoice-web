import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* The stage is a slide: on a web page the tile takes its slot's shape, kept between a phone's portrait (9:16) and 21:9
 * (operator, 2026-11-05), as large as the slot allows and centred in it with the app's own ground around it; on a phone
 * it fills its slot in portrait (the design reference's phone stage). The canvas fills the tile (call-view.css
 * --stage-ratio, useSceneScale). */
const NARROWEST = 9 / 16, WIDEST = 21 / 9;

const conversation = (thread_id, title) => ({ thread_id, title, available: true, reach: { state: "listening" }, harness: "claude-code" });

async function canvasOnStage(page, phone) {
  await installHarness(page, { participants: { first: [conversation("t1", "sidevoice-core")] } });
  await page.goto("/voice/");
  if (phone) await page.getByRole("button", { name: /Choose a conversation/ }).first().click();
  await page.locator("#participants").getByText("sidevoice-core").first().click();
  const slot = page.locator(".stage-slot");
  const tileLocator = page.locator(".stage-tile[data-mood]");
  const canvas = tileLocator.locator("> .stage-canvas");
  await expect(canvas).toBeVisible();
  // Until it is fitted, the tile fills the slot: wait for it to take its shape (a phone's keeps filling it: its scene is scaled).
  await expect.poll(() => tileLocator.evaluate((t) => !!t.style.getPropertyValue("--kw"))).toBe(true);
  return { slot: await slot.boundingBox(), tile: await tileLocator.boundingBox(), canvas: await canvas.boundingBox() };
}

for (const [label, viewport, ranged] of [["a web page, the slot's own shape", { width: 1280, height: 800 }, true], ["a short, wide window, held at 21:9", { width: 1600, height: 560 }, true], ["a tall window, held at 9:16", { width: 920, height: 1500 }, true], ["a phone, filling its slot in portrait", { width: 390, height: 844 }, false]]) {
  test(`on ${label}: the tile keeps its shape, centred in its slot`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { slot, tile, canvas } = await canvasOnStage(page, viewport.width < 900);
    if (ranged) expect(Math.abs(tile.width / tile.height - Math.min(WIDEST, Math.max(NARROWEST, slot.width / slot.height)))).toBeLessThan(0.02);
    else { expect(Math.abs(tile.width - slot.width)).toBeLessThanOrEqual(3); expect(Math.abs(tile.height - slot.height)).toBeLessThanOrEqual(3); expect(tile.height).toBeGreaterThan(tile.width); }
    // As large as fits: one side meets the slot's.
    expect(Math.min(slot.width - tile.width, slot.height - tile.height)).toBeLessThanOrEqual(3);
    // Centred: the bands on either side are equal.
    expect(Math.abs((tile.x - slot.x) - (slot.x + slot.width - tile.x - tile.width))).toBeLessThanOrEqual(2);
    expect(Math.abs((tile.y - slot.y) - (slot.y + slot.height - tile.y - tile.height))).toBeLessThanOrEqual(2);
    // The canvas fills the tile, inside its 1px border.
    expect(Math.abs(canvas.width - tile.width)).toBeLessThanOrEqual(3);
    expect(Math.abs(canvas.height - tile.height)).toBeLessThanOrEqual(3);
  });
}


test("the stage carries no voice-model chips: the title opens what the call runs on, the models among it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await canvasOnStage(page, false);
  await expect(page.locator(".stage-tile .voice-chip, .stage-title .voice-chip")).toHaveCount(0);
  await page.locator(".stage-title .stage-heading").click();
  const details = page.locator(".call-details");
  await expect(details).toBeVisible();
  await expect(details.locator(".voice-model").first()).toBeVisible();
});

test.describe("touch", () => {
  test.use({ hasTouch: true });
  test("on a phone the open title is one surface: the name's frame takes the wash, the heading inside stays clear, no ring on a tap", async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 956 });
    await canvasOnStage(page, true);
    const heading = page.locator(".stage-name .stage-heading");
    const frame = page.locator(".stage-name");
    // The wash is the state layer (a background image over the frame's fill, as every pressable's): fill and layer together.
    const wash = (loc) => loc.evaluate((e) => { const style = getComputedStyle(e); return `${style.backgroundColor} ${style.backgroundImage}`; });
    const bg = (loc) => loc.evaluate((e) => getComputedStyle(e).backgroundColor);
    const closed = await wash(frame);
    await heading.tap();
    await expect(heading).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => wash(frame)).not.toBe(closed);
    expect(await bg(heading)).toBe("rgba(0, 0, 0, 0)");
    expect(await heading.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none");
  });
});
