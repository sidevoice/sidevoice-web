import { expect, test } from "@playwright/test";

/* Scanning the pairing code, as a browser draws it (the half jsdom cannot: the top layer, what is inert, where the focus goes, what
 * the see-through page hides). Against the built catalogue (`npm run catalogue:build`, served statically; CATALOGUE names where),
 * whose stories stand the phone app's camera in (features/pairing/preview-scanner.tsx): the real pairing dialog and the setup's
 * pairing step, Scan in the code's label row. Run with a scratch config that serves storybook-static; not in the Rules' checks. */
const CATALOGUE = process.env.CATALOGUE;
// The suite's own servers draw no catalogue: without one named, these are skipped rather than failed.
test.skip(!CATALOGUE, "needs a served catalogue: set CATALOGUE (e.g. http://127.0.0.1:5586)");
const story = (id) => `${CATALOGUE}/iframe.html?id=product-pairing-scan-a-code--${id}&viewMode=story&globals=theme:light;viewport:mobile2`;
test.use({ viewport: { width: 390, height: 844 } });

const state = (page) => page.evaluate(() => {
  const layer = document.querySelector(".ui-viewfinder-dialog");
  return {
    layer: !!layer, modal: !!layer?.matches(":modal"),
    seeThrough: document.documentElement.getAttribute("data-see-through"),
    body: getComputedStyle(document.body).backgroundColor,
    open: [...document.querySelectorAll("dialog[open]")].map((dialog) => dialog.id || dialog.className),
    hidden: [...document.querySelectorAll("dialog[open]:not(.ui-viewfinder-dialog)")].every((dialog) => getComputedStyle(dialog).visibility === "hidden"),
    focus: document.activeElement?.textContent?.trim() ?? "",
  };
});
const scan = async (page) => { await page.getByRole("button", { name: "Scan QR code" }).first().click(); await page.waitForTimeout(500); };

test("the pairing dialog: the viewfinder is a modal on top, Cancel focused, the page see-through and the dialog out of reach; Escape ends only the scan", async ({ page }) => {
  await page.goto(story("phone-dialog"));
  await page.getByRole("button", { name: "Scan QR code" }).waitFor();
  await scan(page);
  expect(await state(page)).toMatchObject({ layer: true, modal: true, seeThrough: "screen", body: "rgba(0, 0, 0, 0)", hidden: true, focus: "Cancel" });
  // The dialog's own close sits under the viewfinder: a press there reaches the viewfinder, never the dialog.
  const hit = await page.evaluate(() => { const close = document.getElementById("device-pairing-close").getBoundingClientRect();
    return document.elementFromPoint(close.x + close.width / 2, close.y + close.height / 2)?.closest(".ui-viewfinder-dialog") !== null; });
  expect(hit).toBe(true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  expect(await state(page)).toMatchObject({ layer: false, seeThrough: null, open: ["device-pairing"], focus: "Scan QR code" });
});

test("the stand-in reads its code: it lands in the field, recognised, and Connect has the focus", async ({ page }) => {
  await page.goto(story("phone-dialog"));
  await page.getByRole("button", { name: "Scan QR code" }).waitFor();
  await scan(page);
  await page.waitForTimeout(2600);
  expect(await state(page)).toMatchObject({ layer: false, seeThrough: null, focus: "Connect" });
  await expect(page.getByRole("textbox", { name: "Pairing code" })).toHaveValue(/^SV1\./);
  await expect(page.locator(".pairing-recognised")).toHaveText(/Code for “Workstation”/);
});

test("the setup: Escape in the viewfinder ends the scan and the setup stays where it was", async ({ page }) => {
  await page.goto(story("phone-setup"));
  await page.getByRole("button", { name: "Scan QR code" }).waitFor();
  await scan(page);
  expect((await state(page)).modal).toBe(true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  expect(await state(page)).toMatchObject({ layer: false, seeThrough: null, open: ["wizard"], focus: "Scan QR code" });
});

test("held still or reduced, the frame does not breathe", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await page.goto(story("phone-dialog"));
  await page.getByRole("button", { name: "Scan QR code" }).waitFor();
  await scan(page);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".ui-viewfinder-frame")).animationName)).toBe("none");
  await page.close();
});
