import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* A phone's conversations list and its rows' menus, by touch. An open menu turns the page's pointer events off, and the
 * click that ends the tap on a row's ⋯ lands on whatever still takes them: a scrim that did closed the list under the
 * menu and left it off screen. A tap, not a click: a mouse's press never reaches the scrim. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });

const conversation = { thread_id: "t1", title: "sidevoice-web", available: true, reach: { state: "listening" }, harness: "claude-code" };

async function openList(page, people = [conversation]) {
  await installHarness(page, { participants: { first: people } });
  await page.goto("/voice/");
  await page.getByRole("button", { name: /Choose a conversation/ }).first().tap();
  await expect(page.locator("#conversations[data-open]")).toBeVisible();
  // Down: the drop's transform has run, so a tap lands where the row is.
  await expect.poll(() => page.locator("#conversations").evaluate((node) => getComputedStyle(node).transform)).toBe("none");
}

test("a tap on a row's ⋯ opens its menu over the list, which stays open", async ({ page }) => {
  await openList(page);
  await page.locator("#conversations .participant-more").tap();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu).toBeInViewport();
  await expect(page.locator("#conversations")).toHaveAttribute("data-open", "true");
});

test("with a row's menu open, a tap outside closes the menu alone; the next one, the list", async ({ page }) => {
  await openList(page);
  await page.locator("#conversations .participant-more").tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.touchscreen.tap(195, 800);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator("#conversations")).toHaveAttribute("data-open", "true");
  await page.touchscreen.tap(195, 800);
  await expect(page.locator("#conversations")).not.toHaveAttribute("data-open");
});

test("removing a conversation leaves the focus on the next row, not on the page", async ({ page }) => {
  const people = [conversation, { ...conversation, thread_id: "t2", title: "release" }];
  await openList(page, people);
  // The machine takes the removal: its next list is without it (the harness alone would go on listing it).
  await page.route("**/api/presentation/remove", (route) => {
    people.splice(people.findIndex((person) => person.thread_id === route.request().postDataJSON().thread_id), 1);
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.locator("#conversations .participant-more").first().tap();
  await page.getByRole("menuitem", { name: "Remove from this device" }).tap();
  await expect(page.locator("#conversations .participant-row")).toHaveCount(1);
  await expect(page.locator("#conversations .person")).toBeFocused();
});

test("a tap on the dimmed call still puts the list away", async ({ page }) => {
  await openList(page);
  await page.touchscreen.tap(195, 800);
  await expect(page.locator("#conversations")).not.toHaveAttribute("data-open");
});

test("a tap on the dimmed call still puts the transcript away", async ({ page }) => {
  await installHarness(page, { participants: { first: [conversation] } });
  await page.goto("/voice/");
  await page.getByRole("button", { name: /Choose a conversation/ }).first().tap();
  await page.locator("#participants").getByText("sidevoice-web").first().tap();
  await page.locator(".stage-tile[data-mood]").waitFor();
  await page.locator("#transcript-toggle").tap();
  await expect(page.locator("#transcript[data-open]")).toBeVisible();
  await expect.poll(() => page.locator("#transcript").evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(844 * 0.25);
  await page.touchscreen.tap(195, 60);
  await expect(page.locator("#transcript[data-open]")).toHaveCount(0);
});
