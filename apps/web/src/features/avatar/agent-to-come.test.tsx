import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useState } from "react";
import { CallCard } from "../../call-controls/CallCard";
import type { CallControlsHost, CallControlsState } from "../../call-controls/host";
import { cardSnapshot, row } from "../../test/call-card";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { FLOATING_CARD_KEY } from "../../state/floating-card";
import { FloatingCardSettings } from "../settings/FloatingCardSettings";
import { installApp, removeApp } from "../../host/testing";
import { translator } from "../../i18n/translator";
import { AGENT_TO_COME, avatarFor } from "./avatar-spec";
import { avatarColor } from "./bicho-draw";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* Where no conversation's agent is there to show, the floating card and its preview in Settings draw the agent to come
 * (AGENT_TO_COME), a creature exactly as every agent's is drawn — never the old mascot (the mark with a face), which is gone
 * (operator, 2026-12-04). */

const t = translator("en");
afterEach(() => { cleanup(); removeApp(); localStorage.clear(); });

function host(call = cardSnapshot({ participants: [] })): CallControlsHost {
  const state: CallControlsState = { call, level: 0, pointerInside: null, alwaysExpanded: false, muteShortcut: "⌃⌥M" };
  return { subscribe(fn) { fn(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn() };
}

function Card({ of }: { of: CallControlsHost }) {
  const [store] = useState(createRoomStore);
  return <RoomProvider store={store} runtime={false}><CallCard host={of} t={t} /></RoomProvider>;
}

/** The creatures drawn in `root`, by the tone each is tinted with; and whether any engine drawing (the old mascot's kind) is. */
const drawn = (root: ParentNode) => ({
  creatures: [...root.querySelectorAll<HTMLElement>('.sv-avatar[data-style="creature"]')].map((avatar) => avatar.style.getPropertyValue("--av-color")),
  engine: root.querySelectorAll('.sv-avatar[data-style="bichos"]').length,
});

for (const format of ["card", "avatar"] as const) {
  test(`the floating card (${format}) with no conversation draws the agent to come; with one, that conversation's creature`, () => {
    localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format, size: "m" }));
    render(<Card of={host()} />);
    const card = document.querySelector(".floating-card")!;
    expect(drawn(card)).toEqual({ creatures: [avatarColor(AGENT_TO_COME)], engine: 0 });
    cleanup();
    const call = cardSnapshot({ participants: [row("t-login", { selected: true })] });
    render(<Card of={host(call)} />);
    expect(avatarColor(avatarFor("t-login"))).not.toBe(avatarColor(AGENT_TO_COME));
    expect(drawn(document.querySelector(".floating-card")!)).toEqual({ creatures: [avatarColor(avatarFor("t-login"))], engine: 0 });
  });
}

test("Settings › Floating card: with no conversation listed, every style's preview draws the agent to come, in its tone", async () => {
  installApp({ callControls: { settings: vi.fn(async () => ({ alwaysShown: false })), setAlwaysShown: vi.fn() } });
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={t} /></RoomProvider>);
  await screen.findByRole("radiogroup", { name: "Style" });
  const previews = [...document.querySelectorAll<HTMLElement>(".floating-card-preview")];
  expect(previews.length).toBeGreaterThan(1);
  for (const preview of previews) {
    expect(drawn(preview)).toEqual({ creatures: [avatarColor(AGENT_TO_COME)], engine: 0 });
    // The preview is tinted with the creature's colour (it was the mascot's lila).
    expect(preview.style.getPropertyValue("--av-color")).toBe(avatarColor(AGENT_TO_COME));
  }
});
