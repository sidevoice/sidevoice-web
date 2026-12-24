import { expect, test } from "@playwright/test";
import { openCard } from "./motion-states.mjs";

/* The call screen's pieces at the sizes the floating card draws them, measured as drawn (jsdom lays nothing out): the dock's icons in
 * their buttons and its buttons in the card at every size, the line under the picture's title clear of the creature's poster and one
 * line long whatever it says, the words near the creature in a tall window, and the resting title card's window. */

/** What of each sticks out of what holds it, in px. */
const spills = (page) => page.evaluate(() => {
  const box = (node) => node.getBoundingClientRect(), out = [];
  const inside = (name, inner, outer) => {
    const a = box(inner), b = box(outer), by = Math.max(b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom);
    if (by > 0.5) out.push(`${name} by ${by.toFixed(1)}px`);
  };
  const card = document.querySelector(".title-card, .picture-card"), tray = card.querySelector(".call-actions");
  inside("the dock out of the card", tray, card);
  for (const button of tray.querySelectorAll("button")) {
    const name = button.id || button.getAttribute("aria-label");
    inside(`${name} out of the dock`, button, tray);
    for (const icon of button.querySelectorAll("svg")) inside(`${name}'s icon out of it`, icon, button);
  }
  const meter = tray.querySelector(".mic-meter"), icon = tray.querySelector("#mute svg");
  if (box(icon).left < box(meter).right) out.push("the microphone's icon over its meter");
  return out;
});

for (const [format, sizes] of [["card", ["s", "m", "l"]], ["pip", ["s", "m", "l"]]]) for (const size of sizes)
  test(`every icon of the dock is inside its button, and every button inside the card: ${format}, ${size}`, async ({ context }) => {
    const page = await openCard(context, { format, size, expanded: true });
    await page.setViewportSize({ width: 640, height: 640 });
    await page.locator("#call-controls #mute svg").first().waitFor();
    expect(await spills(page)).toEqual([]);
  });

test("the resting title card asks for the window the app draws first: 414 by 110 at Medium", async ({ context }) => {
  const page = await openCard(context, { format: "card", size: "m" });
  expect(await page.evaluate(() => window.__layouts.at(-1))).toMatchObject({ width: 414, height: 110, card: { width: 390, height: 86 } });
});

test("Tab alone brings the title card's dock out and reaches the microphone and the call", async ({ context, browserName }) => {
  test.skip(browserName === "webkit", "WebKit's Tab stops at no button unless the person's system says so.");
  const page = await openCard(context, { format: "card", size: "m" });
  await expect(page.locator("#call-controls")).toHaveCount(0);
  const reached = [];
  for (let press = 0; press < 14 && !reached.includes("connect"); press++) {
    await page.keyboard.press("Tab");
    reached.push(await page.evaluate(() => document.activeElement.id));
  }
  expect(reached).toContain("mute");
  expect(reached).toContain("connect");
  await expect(page.locator("#call-controls")).toBeVisible();
});

test("captions on wears one violet on the avatar's ring and on the dock", async ({ context }) => {
  const ground = async (format, selector) => {
    const page = await openCard(context, { format, expanded: true });
    const button = page.locator(selector);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    // Settled, with the pointer away from it.
    await page.waitForTimeout(400);
    return button.evaluate((node) => { const style = getComputedStyle(node); return [style.backgroundColor, style.color]; });
  };
  expect(await ground("avatar", ".avatar-control[data-control=captions] button")).toEqual(await ground("pip", "#captions-toggle"));
});

/** The card told the agent's reach, with its reason. */
const holding = (page, detail) => page.evaluate((detail) => {
  const { call } = window.__cardState, id = call.conversation;
  const people = call.facts.people.map((person) => (id.endsWith(person.thread_id) ? { ...person, reach: { state: "holding", detail } } : person));
  window.__cardState = { ...window.__cardState, call: { ...call, mood: "holding", facts: { ...call.facts, people } } };
  window.__cardListener(window.__cardState);
}, detail);

for (const size of ["s", "m", "l"]) test(`the line under the picture's title is one line, clear of the creature and its poster: ${size}`, async ({ context }) => {
  const line = (page) => page.evaluate(() => {
    const card = document.querySelector(".picture-card").getBoundingClientRect(), note = [...document.querySelectorAll(".stage-holding")].find((node) => node.textContent);
    const box = note.getBoundingClientRect(), row = note.querySelector(".stage-holding-line").getBoundingClientRect();
    return { rows: Math.round(box.height / parseFloat(getComputedStyle(note).lineHeight)), over: box.right - card.right, bottom: box.bottom, row: row.height,
      poster: document.querySelector(".stage-wanted")?.getBoundingClientRect().top ?? null };
  });
  const page = await openCard(context, { format: "pip", size });
  await holding(page, "Its machine is asleep, and what you say waits in the queue until somebody opens the lid again");
  await expect(page.locator(".stage-holding-why")).toBeVisible();
  const asleep = await line(page);
  expect(asleep.rows).toBeLessThanOrEqual(2); // its padding counted: one line of words
  expect(asleep.bottom).toBeLessThan(100);
  expect(asleep.over).toBeLessThan(0);
  await page.close();

  const back = await openCard(context, { format: "pip", size, state: "reconnecting" });
  await expect(back.getByText("Reconnecting…")).toBeVisible();
  await back.locator(".stage-wanted").waitFor();
  await expect.poll(async () => { const { bottom, poster } = await line(back); return poster - bottom; }).toBeGreaterThan(0);
});

test("in a tall window the picture's words stand under the creature, not down at the dock", async ({ context }) => {
  const page = await openCard(context, { format: "pip" });
  await page.setViewportSize({ width: 420, height: 900 });
  await page.evaluate(() => { window.__cardState = { ...window.__cardState, size: { width: 420, height: 900 } }; window.__cardListener(window.__cardState); });
  // The framing stands the creature's feet two thirds down its tile (creature/stage-frame.ts): the words start a tenth further at the most.
  await expect.poll(() => page.evaluate(() => {
    const tile = document.querySelector(".stage-slot > .stage-tile").getBoundingClientRect(), words = document.querySelector(".stage-captions").getBoundingClientRect();
    return tile.height > 400 && (words.top - tile.top) / tile.height;
  })).toBeLessThan(0.78);
});
