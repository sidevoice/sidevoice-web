import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";
import { conversation } from "./motion-states.mjs";

/* Collapsing the desktop's conversations column into its rail changes its width alone (operator, 2026-11-07; T9): every
 * creature stays where it was in the list, across as well as down (the rail's middle is the avatars' column), the
 * machine's icon keeps its size and place, and the heading keeps its icon and its count (the expand control is in the
 * brand row, sidevoice-web#645). */

const people = Array.from({ length: 4 }, (_, i) => conversation(i + 1));

async function geometry(page) {
  return page.locator("#conversations").evaluate((aside) => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top * 10) / 10, height: Math.round(r.height * 10) / 10, width: Math.round(r.width * 10) / 10 }; };
    const visible = (el) => el.getClientRects().length > 0;
    const icon = aside.querySelector(".sidebar-heading > svg");
    const count = [...aside.querySelectorAll(".sidebar-heading .conversations-count")].find(visible);
    return {
      head: box(aside.querySelector(".sidebar-head")),
      machineIcon: box(aside.querySelector(".sidebar-group-label svg")),
      rows: [...aside.querySelectorAll("#participants .participant-row")].map((row) => box(row)),
      avatars: [...aside.querySelectorAll("#participants .conversation-avatar")].map((avatar) => { const b = avatar.getBoundingClientRect(); return { top: box(avatar).top, height: box(avatar).height, centre: Math.round((b.left + b.width / 2) * 10) / 10 }; }),
      heading: { icon: icon && { ...box(icon), left: Math.round(icon.getBoundingClientRect().left * 10) / 10 }, count: count?.textContent },
    };
  });
}

test("the rail keeps every creature where the list had it, and the same chip and icons", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await installHarness(page, { participants: { first: people } });
  await page.addInitScript(() => localStorage.setItem("sidevoice.motion", "still"));
  await page.goto("/voice/");
  await page.locator("#participants .participant-row").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const aside = page.locator("#conversations");
  await expect(aside).not.toHaveAttribute("data-collapsed");
  const list = await geometry(page);
  expect(list.rows).toHaveLength(people.length);
  expect(list.heading.count).toBe(String(people.length));
  expect(list.heading.icon.height).toBe(16);
  expect(list.machineIcon.height).toBe(16);
  // T41: the rail's count badge waits unseen while the list is open (the heading's words say the count).
  const badge = () => aside.locator(".sidebar-heading .conversations-badge").evaluate((el) => {
    const r = el.getBoundingClientRect(), a = el.closest("#conversations").getBoundingClientRect();
    return { opacity: getComputedStyle(el).opacity, text: el.textContent, inside: r.left >= a.left && r.right <= a.right - 1 };
  });
  expect((await badge()).opacity).toBe("0");
  // Each creature's square (its box's ::before, in the creature's colour): drawn in the open list, gone in the rail (T41).
  const squares = () => aside.locator("#participants .conversation-avatar .sv-avatar").evaluateAll((boxes) =>
    boxes.map((box) => { const square = getComputedStyle(box, "::before"); return { drawn: square.backgroundImage !== "none", opacity: square.opacity }; }));
  expect(await squares()).toEqual(people.map(() => ({ drawn: true, opacity: "1" })));

  await page.locator("[data-conversations-toggle]").click();
  await expect(aside).toHaveAttribute("data-collapsed", "true");
  // The width animates; the heights must not move at any point, but compare once it has settled.
  await expect.poll(() => aside.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(100);
  const rail = await geometry(page);

  expect(rail.head).toEqual({ ...list.head, width: rail.head.width });
  expect(rail.machineIcon).toEqual(list.machineIcon);
  expect(rail.rows.map(({ top, height }) => ({ top, height }))).toEqual(list.rows.map(({ top, height }) => ({ top, height })));
  expect(rail.avatars).toEqual(list.avatars);
  // The rail's middle is the avatars' column: half the rail's width less its 1px edge (40px in).
  const railBox = await aside.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, width: r.width }; });
  for (const avatar of rail.avatars) expect(Math.abs(avatar.centre - (railBox.left + (railBox.width - 1) / 2))).toBeLessThanOrEqual(0.5);
  expect(rail.heading).toEqual(list.heading);
  // In the rail the count is a badge on the icon's corner, shown (held still: at once), never past the rail's edge.
  expect(await badge()).toEqual({ opacity: "1", text: String(people.length), inside: true });
  expect(await squares()).toEqual(people.map(() => ({ drawn: true, opacity: "0" })));
});
