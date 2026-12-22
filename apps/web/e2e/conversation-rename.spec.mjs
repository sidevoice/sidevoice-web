import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* Renaming a conversation from the sidebar (sidevoice-web#158), through the real runtime against a machine that answers
 * `/api/presentation/rename`: the row shows the name at once and keeps it once the machine has it; a refusal puts the old name
 * back and says why; an empty name is refused where it is typed and never sent; the field takes focus once the menu is gone
 * and keeps it, and Escape puts the edit away (on a phone, not the sheet). */

const conversation = (thread_id, title) => ({ thread_id, title, available: true, reach: { state: "listening" }, harness: "claude-code" });
const people = () => ({ first: [conversation("t1", "Fix the slow login"), conversation("t2", "Review the nightly backups")] });

async function openList(page, participants) {
  const fake = await installHarness(page, { participants });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/voice/");
  await page.locator("#participants .participant-row").nth(1).waitFor();
  return fake;
}
const rowOf = (page, title) => page.locator("#participants .participant-row", { hasText: title });
async function startRename(page, title) {
  await rowOf(page, title).locator(".person").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const field = page.getByRole("textbox", { name: "Conversation name" });
  // The menu hands focus back a frame after it closes: the field keeps it.
  await expect(field).toBeFocused();
  await page.waitForTimeout(400);
  await expect(field).toBeFocused();
  return field;
}

test("the menu has Rename on top and the removal below a hairline, and Rename saves the typed name, trimmed", async ({ page }) => {
  const participants = people();
  const fake = await openList(page, participants);
  await rowOf(page, "Review the nightly backups").locator(".person").click({ button: "right" });
  const menu = page.getByRole("menu");
  expect(await menu.locator("[role=menuitem], [role=separator]").evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute("role")}:${node.textContent}`)))
    .toEqual(["menuitem:Rename", "separator:", "menuitem:Remove from this device"]);
  await page.keyboard.press("Escape");
  const field = await startRename(page, "Review the nightly backups");
  expect(await field.evaluate((input) => [input.selectionStart, input.selectionEnd, input.value.length])).toEqual([0, 26, 26]);
  await page.keyboard.type("  Nightly   backups ");
  await page.keyboard.press("Enter");
  await expect(rowOf(page, "Nightly backups").locator(".person-name")).toHaveText("Nightly backups");
  await expect(field).toHaveCount(0);
  // Focus is back on the row, where the person was.
  await expect(rowOf(page, "Nightly backups").locator(".person")).toBeFocused();
  expect(fake.renames).toEqual([{ machine: "first", thread_id: "t2", title: "Nightly backups" }]);
  // The machine's own list has it too: a poll does not take it back.
  await page.waitForTimeout(1500);
  await expect(rowOf(page, "Nightly backups").locator(".person-name")).toHaveText("Nightly backups");
});

test("from the ⋯: the same, and Escape puts the edit away and sends nothing", async ({ page }) => {
  const fake = await openList(page, people());
  const row = rowOf(page, "Fix the slow login");
  await row.hover();
  await row.getByRole("button", { name: /^Options for/ }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const field = page.getByRole("textbox", { name: "Conversation name" });
  await expect(field).toBeFocused();
  await page.keyboard.type("Something else");
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(row.locator(".person-name")).toHaveText("Fix the slow login");
  await expect(row.locator(".person")).toBeFocused();
  expect(fake.renames).toEqual([]);
});

test("an empty name is refused under the field and never sent; correcting it clears the refusal", async ({ page }) => {
  const fake = await openList(page, people());
  const field = await startRename(page, "Review the nightly backups");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Give the conversation a name." })).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  expect(fake.renames).toEqual([]);
  await page.keyboard.type("Backups");
  await expect(page.getByRole("alert").filter({ hasText: "Give the conversation a name." })).toHaveCount(0);
});

test("a refusal puts the old name back and says why in the page's words", async ({ page }) => {
  const fake = await openList(page, people());
  fake.renameMode = "refuse";
  await startRename(page, "Review the nightly backups");
  await page.keyboard.type("Backups");
  await page.keyboard.press("Enter");
  await expect(rowOf(page, "Review the nightly backups").locator(".person-name")).toHaveText("Review the nightly backups");
  await expect(page.getByText("The machine could not save the change. Try again.")).toBeVisible();
  expect(fake.renames).toHaveLength(1);
});

test.describe("on a phone", () => {
  // A touch screen: its coarse pointer is what sets the field's 16px floor.
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test("Rename from the sheet's ⋯; Escape in the field leaves the sheet open", async ({ page }) => {
    await installHarness(page, { participants: people() });
    await page.goto("/voice/");
    await page.locator(".room-header .conversations-toggle").click();
    const sheet = page.locator("#conversations");
    await expect(sheet).toHaveAttribute("data-open", "true");
    await rowOf(page, "Review the nightly backups").getByRole("button", { name: /^Options for/ }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const field = page.getByRole("textbox", { name: "Conversation name" });
    await expect(field).toBeFocused();
    // 16px at least: below it iOS zooms the page into the field.
    expect(await field.evaluate((input) => parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
    await page.keyboard.press("Escape");
    await expect(field).toHaveCount(0);
    await expect(sheet).toHaveAttribute("data-open", "true");
  });
});
