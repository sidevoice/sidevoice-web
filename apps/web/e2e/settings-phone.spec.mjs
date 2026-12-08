import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* Settings on a phone, in real browsers (PHONE-SETTINGS-SPEC part 1): the list of sections, a section's page under it, a
 * machine's page under Machines — one history entry each, so the system's back goes up a level and, from the list,
 * closes Settings without leaving the room; Escape does the same; the back arrow before the title leaves Settings from
 * the list, and every close takes every entry back off. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** What Settings has in the history where the page is now: its levels, or nothing. */
const levels = (page) => page.evaluate(() => history.state?.sidevoiceSettings?.stack ?? null);

test("a phone's Settings: the system's back and Escape go up a level, and from the list close it, in the room still", async ({ page }) => {
  await installHarness(page);
  await page.goto("/voice/");
  await page.waitForFunction(() => !!window.sidevoiceActions);
  const room = page.url();
  const dialog = page.locator("#language-settings");
  const title = page.locator("#settings-title");

  await page.locator("#settings-open").click();
  await expect(dialog).toBeVisible();
  await expect(title).toHaveText("Settings");
  await expect(title).toBeFocused();
  await expect(page.locator("#settings-machines .settings-menu-summary")).toHaveText(/^E2E Host · Online$/);
  await page.locator("#settings-machines").click();
  await expect(title).toHaveText("Machines");
  const machine = page.locator("#pane-machines [data-machine-row][data-name='E2E Host']");
  // Online: a dot on its icon, said in its name.
  await expect(machine).toHaveAccessibleName(/Online/);
  await machine.click();
  await expect(title).toHaveText("E2E Host");
  await expect(page.getByRole("button", { name: "Back to Machines" })).toBeVisible();
  expect(await levels(page)).toEqual(["list", "machines", expect.any(String)]);

  // The system's back, a level at a time, focus on what led there; from the list, Settings closes.
  await page.goBack();
  await expect(title).toHaveText("Machines");
  await expect(machine).toBeFocused();
  await page.goBack();
  await expect(title).toHaveText("Settings");
  await expect(page.locator("#settings-machines")).toBeFocused();
  await page.goBack();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(room);
  await expect(page.locator("h1.brand")).toBeAttached();

  // Opened again it is at the list, left by the back arrow before the title; on a page only the page's Back shows, and
  // Escape there goes up.
  const leave = page.locator("#settings-close");
  await page.locator("#settings-open").click();
  await expect(title).toHaveText("Settings");
  await expect(leave).toBeVisible();
  await page.locator("#settings-advanced").click();
  await expect(title).toHaveText("Advanced");
  await expect(page.getByRole("button", { name: "Back to Settings" })).toBeVisible();
  await expect(leave).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(title).toHaveText("Settings");
  await expect(dialog).toBeVisible();
  await leave.click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => levels(page)).toBeNull();
  expect(page.url()).toBe(room);

  // Closed from a page, as the runtime may close it, its entries come back off.
  await page.locator("#settings-open").click();
  await page.locator("#settings-call").click();
  await expect(title).toHaveText("Call");
  await page.evaluate(() => document.getElementById("language-settings").close());
  await expect(dialog).toBeHidden();
  await expect.poll(() => levels(page)).toBeNull();
  expect(page.url()).toBe(room);
});

test("a phone's Settings leaves no entry behind, however it is closed; the system's back from the room is the room's, and a forward does not reopen it", async ({ page }) => {
  await installHarness(page);
  // A page before the room, so a back that goes one too far, or one too few, is seen.
  await page.goto("about:blank");
  await page.goto("/voice/");
  await page.waitForFunction(() => !!window.sidevoiceActions);
  const room = page.url();
  const dialog = page.locator("#language-settings");
  const title = page.locator("#settings-title");
  const open = page.locator("#settings-open");
  const leave = page.locator("#settings-close");

  // Opened and closed three times, three ways (the arrow from the list, the page's Back and then the arrow, the runtime closing
  // it from a page): an entry per level while it is open, none after, never more than the opening made.
  await open.click();
  await expect(title).toHaveText("Settings");
  expect(await levels(page)).toEqual(["list"]);
  await leave.click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => levels(page)).toBeNull();

  await open.click();
  await page.locator("#settings-advanced").click();
  await expect(title).toHaveText("Advanced");
  expect(await levels(page)).toEqual(["list", "advanced"]);
  // The page's Back is not taken while a slide is under way.
  await expect(page.locator(".settings-content")).not.toHaveAttribute("data-motion", /.+/);
  await page.getByRole("button", { name: "Back to Settings" }).click();
  await expect(title).toHaveText("Settings");
  await expect.poll(() => levels(page)).toEqual(["list"]);
  await leave.click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => levels(page)).toBeNull();

  await open.click();
  await page.locator("#settings-call").click();
  await expect(title).toHaveText("Call");
  await page.evaluate(() => document.getElementById("language-settings").close());
  await expect(dialog).toBeHidden();
  await expect.poll(() => levels(page)).toBeNull();
  expect(page.url()).toBe(room);

  // One back from the room goes to the page before it: no entry of Settings was left between.
  await page.goBack();
  expect(page.url()).toBe("about:blank");
  await page.goForward();
  expect(page.url()).toBe(room);
  await expect(dialog).toBeHidden();

  // Left by the system's back from the list, it closes in the room, and a forward onto its entry leaves it closed.
  await page.waitForFunction(() => !!window.sidevoiceActions);
  await open.click();
  await expect(title).toHaveText("Settings");
  await page.goBack();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(room);
  await page.goForward();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(room);
  // And it opens again at its list, with one entry.
  await open.click();
  await expect(title).toHaveText("Settings");
  expect(await levels(page)).toEqual(["list"]);
});
