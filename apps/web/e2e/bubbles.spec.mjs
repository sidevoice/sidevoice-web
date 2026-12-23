import { test, expect } from "@playwright/test";

test("a reply cut off is drawn like a complete one, the rest quiet after the cut and its Interrupted tag, in both themes", async ({ page }) => {
  await page.goto("/voice/");
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.className = "call-layout";
    host.innerHTML = `<section class="transcript"><div class="message-group" data-role="assistant">
      <div class="chat-bubble" data-role="assistant" data-position="first">Complete</div>
      <div class="chat-bubble" data-role="assistant" data-position="last" data-interrupted="true"><span class="cut-text"><span class="cut-heard">Interrupted</span><span class="cut-point"></span><span class="cut-rest"> and the rest</span><span class="ui-badge cut-tag" data-tone="neutral" data-appearance="soft" data-size="sm"><span class="ui-badge-label">Interrupted</span></span></span></div>
    </div></section>`;
    document.body.append(host);
  });
  for (const theme of ["light", "dark"]) {
    const paints = await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      const [complete, interrupted] = document.querySelectorAll(".call-layout .chat-bubble");
      // How far an element's fill is from what is under it, both painted on a canvas (any colour syntax, any alpha).
      const shows = (node) => {
        const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const paint = (colour) => { context.fillStyle = colour; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const under = [];
        for (let up = node.parentElement; up; up = up.parentElement) under.unshift(getComputedStyle(up).backgroundColor);
        paint("#fff");
        const ground = under.map(paint).at(-1), filled = paint(getComputedStyle(node).backgroundColor);
        return Math.max(...ground.map((value, i) => Math.abs(value - filled[i])));
      };
      const rest = getComputedStyle(interrupted.querySelector(".cut-rest"));
      const box = (node) => { const style = getComputedStyle(node); return [style.backgroundColor, style.borderTopColor, style.boxShadow]; };
      const page = document.createElement("i");
      page.style.background = "var(--sv-bg)";
      document.body.append(page);
      const white = getComputedStyle(page).backgroundColor;
      page.remove();
      return { white, bubble: shows(complete), complete: box(complete), interrupted: box(interrupted), fill: shows(interrupted.querySelector(".cut-tag")), rest: rest.color === getComputedStyle(interrupted).color, mark: getComputedStyle(interrupted.querySelector(".cut-point")).opacity };
    }, theme);
    // The agent's words are a bubble in the page's own tone, standing out from the transcript's sunken ground (2026-12-22).
    expect(paints.complete[0], theme).toBe(paints.white);
    expect(paints.bubble, theme).toBeGreaterThan(3);
    // An interrupted reply wears the same bubble: the cut is its words', the rest quiet, and the tag (a Badge, as UnheardReply draws it) with its own fill.
    expect(paints.interrupted, theme).toEqual(paints.complete);
    expect(paints.fill, theme).toBeGreaterThan(8);
    // The rest is in a quieter ink than what was heard.
    expect(paints.rest, theme).toBe(false);
    // The mark at the cut shows on hover only.
    expect(paints.mark, theme).toBe("0");
  }
});

test("what is said on the stage turns its pages at once where the device asks for less motion", async ({ page }) => {
  await page.goto("/voice/");
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.className = "call-layout";
    host.innerHTML = `<span class="paged-text"><span class="paged-text-run">Okay, so here's what I'd like you to do next.</span></span>`;
    document.body.replaceChildren(host);
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A page turns at once: no scroll (app.css leaves every transition a hair long, never a visible one).
  expect(parseFloat(await page.evaluate(() => getComputedStyle(document.querySelector(".paged-text-run")).transitionDuration))).toBeLessThan(.01);
  // Nor does a shorter last page ease to its height.
  expect(parseFloat(await page.evaluate(() => getComputedStyle(document.querySelector(".paged-text")).transitionDuration))).toBeLessThan(.01);
});
