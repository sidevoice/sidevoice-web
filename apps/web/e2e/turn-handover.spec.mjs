import { expect, test } from "@playwright/test";
import { openRoom } from "./motion-states.mjs";

/* The person's open turn becoming their message in the transcript (features/conversation/turn-handover.ts), in a real browser: only
 * there is anything laid out and moved. Each case has a list longer than its window, at its foot. */

const COPIES = ".turn-ghost, .turn-ghost-part, .turn-skin, .turn-rim, .turn-words";
const LONG = "Can you look at why the settings dialog takes a second to open on my phone, and tell me what you find before changing anything in it? "
  + "I would rather know what it costs first, and then decide between the two of us whether it is worth doing now.";

/** Patches the room as the runtime would: `said`, one more message at the end of the list; `turn`, the person's turn's phase, or over. */
const room = (page, { said = null, turn }) => page.evaluate(({ said, turn }) => {
  const { store } = window.sidevoiceUI, { facts } = store.getState(), thread = `${facts.people.find((person) => person.thread_id === "t1").node}|t1`;
  const message = ([role, text], i) => ({ segment: `m${facts.history.length + i}`, thread, role, text, name: "", time: Date.now(), session: "audit", seq: facts.history.length + i, delivery: "read" });
  store.patch({ history: [...facts.history, ...(said ?? []).map(message)],
    ...(turn === undefined ? {} : { userLive: turn === "listening", pendingPhase: turn ?? "", userTurn: turn ? { id: "u1", segment: "turn:u1", thread } : null }) });
}, { said, turn });

const inTheTranscript = async (page, turn) => {
  await openRoom(page, { state: "transcribing", after: "transcript" });
  await room(page, { said: Array.from({ length: 24 }, (_, i) => [i % 2 ? "assistant" : "user", `Message ${i + 1}, long enough to take most of a line.`]), turn: null });
  await expect(page.locator(".message-group")).toHaveCount(24);
  await room(page, { turn });
  await expect(page.locator("#messages .turn-pill")).toHaveCount(turn ? 1 : 0);
  // (at rest, its own coming in over)
  await page.evaluate(() => Promise.all(document.getElementById("messages").getAnimations({ subtree: true }).filter((move) => move.effect.getTiming().iterations === 1).map((move) => move.finished.catch(() => {}))));
};

test("a message of several lines grows out of the pill: the list's foot stays where it is, and no copy is left, to see or to press", async ({ page }) => {
  await inTheTranscript(page, "transcribing");
  // Held at five moments of its growth, so a slow machine sees what a fast one does.
  await page.evaluate(() => {
    window.__grown = new Promise((resolve) => {
      const list = document.getElementById("messages"), box = (nodes) => {
        const all = [...nodes].map((node) => node.getBoundingClientRect());
        return [Math.min(...all.map((r) => r.left)), Math.min(...all.map((r) => r.top)), Math.max(...all.map((r) => r.right)), Math.max(...all.map((r) => r.bottom))].map(Math.round);
      };
      const pill = box([list.querySelector(".turn-pill")]);
      new MutationObserver((_, watch) => {
        const bubble = list.querySelector("[data-handed=growing]");
        if (!bubble) return;
        watch.disconnect();
        const moves = bubble.getAnimations({ subtree: true });
        const at = [0, 130, 260, 390, 520].map((time) => {
          for (const move of moves) { move.pause(); move.currentTime = time; }
          return { height: list.scrollHeight, top: list.scrollTop, box: box(bubble.querySelectorAll(".turn-skin > span")) };
        });
        resolve({ pill, at, whole: box([bubble]) });
        window.__letGo = () => { for (const move of moves) move.finish(); };
      }).observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-handed"] });
    });
  });
  await room(page, { said: [["user", LONG]], turn: null });
  const { pill, at, whole } = await page.evaluate(() => window.__grown);
  // It starts as the pill, and is the message in the end, several lines tall.
  const near = (box, other) => box.forEach((edge, i) => expect(Math.abs(edge - other[i]), `${box} is ${other}`).toBeLessThanOrEqual(1));
  near(at[0].box, pill);
  near(at.at(-1).box, whole);
  expect(whole[3] - whole[1]).toBeGreaterThan(2 * (pill[3] - pill[1]));
  // Meanwhile what the pill had is a picture.
  await expect(page.locator("#messages .turn-ghost-part")).toHaveCount(2);
  await expect(page.locator("#messages").getByRole("button", { name: "Cancel sending" })).toHaveCount(0);
  await expect(page.locator("#messages").getByRole("img", { name: "Transcribing what you said" })).toHaveCount(0);
  await page.evaluate(() => window.__letGo());
  await expect(page.locator(COPIES)).toHaveCount(0);
  const after = await page.evaluate(() => { const list = document.getElementById("messages"); return { height: list.scrollHeight, top: list.scrollTop, left: list.scrollHeight - list.scrollTop - list.clientHeight }; });
  expect(after.left).toBeLessThanOrEqual(1);
  for (const { height, top } of at) expect({ height, top }).toEqual({ height: after.height, top: after.top });
});

test("a message long enough to fold takes the pill's place at once, whole and in sight: nothing of it is drawn anywhere else", async ({ page }) => {
  await inTheTranscript(page, "transcribing");
  // Every frame from the one it is first drawn on, for longer than a growth takes.
  await page.evaluate(() => {
    const list = document.getElementById("messages");
    window.__drawn = new Promise((resolve) => {
      const seen = [];
      const look = () => {
        const more = list.querySelector(".see-more"), bubble = more?.closest(".chat-bubble");
        if (bubble) {
          const own = bubble.getBoundingClientRect(), pieces = [...bubble.querySelectorAll(".turn-skin > span, .see-more")].map((node) => node.getBoundingClientRect());
          seen.push({ at: performance.now(), outside: Math.round(Math.max(0, ...pieces.map((piece) => Math.max(piece.bottom - own.bottom, own.top - piece.top)))),
            foot: Math.round(list.scrollHeight - list.scrollTop - list.clientHeight), height: list.scrollHeight });
        }
        if (seen.length > 3 && seen.at(-1).at - seen[0].at > 700) resolve(seen); else requestAnimationFrame(look);
      };
      look();
    });
  });
  await room(page, { said: [["user", Array(8).fill(LONG).join(" ")]], turn: null });
  const drawn = await page.evaluate(() => window.__drawn);
  expect(Math.max(...drawn.map((frame) => frame.outside))).toBe(0);
  expect(Math.max(...drawn.map((frame) => frame.foot))).toBeLessThanOrEqual(1);
  expect(new Set(drawn.map((frame) => frame.height)).size).toBe(1);
  await expect(page.locator(COPIES)).toHaveCount(0);
});

test("a reply that comes while the person speaks again goes in over their pill, which stays the same one", async ({ page }) => {
  await inTheTranscript(page, null);
  await room(page, { said: [["user", "And this too."]], turn: "listening" });
  const pill = page.locator("#messages .turn-pill");
  await expect(pill).toHaveCount(1);
  await pill.evaluate((node) => { window.__pill = node; });
  await room(page, { said: [["assistant", "Here is the first answer."]] });
  await expect(page.locator(".message-group").nth(-2)).toContainText("Here is the first answer.");
  await expect(pill).toHaveCount(1);
  expect(await pill.evaluate((node) => node === window.__pill)).toBe(true);
});

test("another conversation is not shown the pill of the one before, in the transcript nor on the stage", async ({ page }) => {
  await inTheTranscript(page, "listening");
  await expect(page.locator(".stage-captions .turn-pill")).toHaveCount(1);
  const left = await page.evaluate(async (copies) => {
    // The harness's room answers that the call has no conversation, so the call asks for this one again: until it is told, every
    // row waits (disabled), and a press then does nothing. Pressed in the same task as the row is seen to take it.
    const row = () => [...document.querySelectorAll("#participants button")].find((button) => button.textContent.includes("project-4"));
    while (row().disabled) await new Promise(requestAnimationFrame);
    row().click();
    const seen = [];
    for (let i = 0; i < 12; i += 1) { await new Promise(requestAnimationFrame); seen.push(document.querySelectorAll(copies).length); }
    return seen;
  }, COPIES);
  await expect(page.locator("#messages .turn-pill, .stage-captions .turn-pill")).toHaveCount(0);
  expect(Math.max(...left)).toBe(0);
});
