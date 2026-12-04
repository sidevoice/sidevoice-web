import { afterEach, expect, test } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { CARD_AVATARS, CARD_MUTED_MARKS, CardAvatarScope, CardMutedScope, applyCardAvatar, applyCardMuted, startCardAvatar, startCardMuted, useCardAvatar,
  useCardMuted } from "./card-avatar";
import { VARIANTS_KEY } from "./variants";

/* The open decisions on the floating card's avatar format (lib/card-avatar.ts): the card page's root carries each option, the page
 * sets it from its variants store and follows it; today's is no attribute. */

afterEach(() => {
  cleanup();
  localStorage.removeItem(VARIANTS_KEY);
  applyCardAvatar(document.documentElement, "current");
  applyCardMuted(document.documentElement, "foot");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the stored options on the root, followed; with nothing stored or an unknown one, today's: no attribute", () => {
  expect(CARD_AVATARS[0]).toBe("current");
  expect(CARD_MUTED_MARKS[0]).toBe("foot");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "card-avatar": "arc", "card-muted": "ring-right" }));
  const stops = [startCardAvatar(), startCardMuted()];
  expect(root().getAttribute("data-sv-card-avatar")).toBe("arc");
  expect(root().getAttribute("data-sv-card-muted")).toBe("ring-right");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "card-avatar": "orbit", "card-muted": "side-left" }));
  changed();
  expect(root().getAttribute("data-sv-card-avatar")).toBe("orbit");
  expect(root().getAttribute("data-sv-card-muted")).toBe("side-left");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "card-avatar": "huge", "card-muted": "foot" }));
  changed();
  expect(root().hasAttribute("data-sv-card-avatar")).toBe(false);
  expect(root().hasAttribute("data-sv-card-muted")).toBe(false);
  for (const stop of stops) stop();
});

function Shown() {
  return <output>{useCardAvatar() + " " + useCardMuted()}</output>;
}
const shown = () => document.querySelector("output")!.textContent;
const set = async (change: () => void) => { await act(async () => { change(); }); };

test("the card draws the root's options, following them live; a Scope wins over the root", async () => {
  render(<Shown />);
  expect(shown()).toBe("current foot");
  await set(() => { applyCardAvatar(root(), "pill"); applyCardMuted(root(), "side-right"); });
  expect(shown()).toBe("pill side-right");
  cleanup();
  render(<CardAvatarScope look="rails"><CardMutedScope look="ring-left"><Shown /></CardMutedScope></CardAvatarScope>);
  expect(shown()).toBe("rails ring-left");
});
