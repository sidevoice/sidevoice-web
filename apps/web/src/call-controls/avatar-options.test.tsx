import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CallCard, CLICK_GUARD_MS } from "./CallCard";
import { createCardRoom } from "./card-room";
import type { CallControlsHost, CallControlsState } from "./host";
import { RoomProvider } from "../app/RoomProvider";
import { FLOATING_CARD_KEY, type CardFormat } from "../state/floating-card";
import { applyCardAvatar, applyCardMuted, CARD_AVATARS, CARD_MUTED_MARKS, type CardAvatar } from "../lib/card-avatar";
import { cardSnapshot, row } from "../test/call-card";
import { translator } from "../i18n/translator";

vi.mock("../services/room-session-controller.js", () => ({}));

/* The floating card's avatar format with its controls drawn near the creature (lib/card-avatar.ts, an open decision), and where
 * what opens from any format goes (open-side.ts, decided): the card drawn as its page draws it, on a host that records commands. */

const ROWS = [row("t-web", { title: "sidevoice-web", selected: true }), row("t-brand", { title: "brand/web" }), row("t-docs", { title: "docs" })];

function page(format: CardFormat, extra: Partial<CallControlsState> = {}) {
  localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format, size: "m" }));
  const state: CallControlsState = { call: cardSnapshot({ participants: ROWS, canSkip: true }), level: 0, pointerInside: null, alwaysExpanded: false, muteShortcut: "", ...extra };
  const host: CallControlsHost = { subscribe: (listener) => { listener(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn() };
  const card = createCardRoom((command) => host.run(command));
  const wrapped: CallControlsHost = { ...host, subscribe: (listener) => host.subscribe((next) => { card.apply(next); listener(next); }) };
  render(<RoomProvider store={card.store} runtime={false}><CallCard host={wrapped} t={translator("en")} /></RoomProvider>);
  return host;
}

const root = document.documentElement;
afterEach(() => {
  cleanup();
  localStorage.removeItem(FLOATING_CARD_KEY);
  applyCardAvatar(root, "current");
  applyCardMuted(root, "foot");
  vi.useRealTimers();
});
const opens = () => document.querySelector(".floating-card")!.getAttribute("data-open");

test("every format opens below while the host says the room below holds it, in either half; above only where it does not", () => {
  const lower = { vertical: "lower", horizontal: "right" } as const;
  for (const format of ["card", "pip", "avatar"] as const) {
    page(format, { place: lower, room: { left: 100, right: 0, below: 400, above: 500 } });
    expect(opens(), format).toBe("down");
    cleanup();
    page(format, { place: { vertical: "upper", horizontal: "right" }, room: { left: 100, right: 0, below: 40, above: 600 } });
    expect(opens(), format).toBe("up");
    cleanup();
    // A host that does not measure the room below keeps the half rule.
    page(format, { place: lower, room: { left: 100, right: 0 } });
    expect(opens(), format).toBe("up");
    cleanup();
  }
  // The avatar with its controls on the creature needs only its voice text's room: 130px below is enough there, not for today's.
  page("avatar", { place: lower, room: { left: 0, right: 0, below: 130, above: 600 } });
  expect(opens()).toBe("up");
  cleanup();
  applyCardAvatar(root, "arc");
  page("avatar", { place: lower, room: { left: 0, right: 0, below: 130, above: 600 } });
  expect(opens()).toBe("down");
});

const OPTIONS = CARD_AVATARS.filter((look): look is Exclude<CardAvatar, "current"> => look !== "current");

test.each(OPTIONS)("%s: the controls near the creature, named, in place of the compact card; they act", (look) => {
  vi.useFakeTimers();
  applyCardAvatar(root, look);
  const host = page("avatar");
  const card = document.querySelector(".floating-card")!;
  expect(card).toHaveAttribute("data-avatar-look", look);
  expect(document.querySelector(".compact-card")).toBeNull();
  const group = screen.getByRole("group", { name: "Call controls" });
  expect(group).toHaveAttribute("data-look", look);
  const controls = within(group);
  for (const name of ["Mute", /^(Show|Hide) captions$/, "Skip what is playing", "Hang up", "More options"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
  // The way to the other conversations: a button of its own, or (the orbit) the call's own at the ring's top.
  expect(controls.getByRole("button", { name: "Conversations (3)" })).toHaveAttribute("aria-expanded", "false");
  // Folded, but there for Tab: focus from the keyboard brings them out.
  expect(card).not.toHaveAttribute("data-expanded");
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(controls.getByRole("button", { name: "Mute" }));
  expect(host.run).toHaveBeenCalledWith({ command: "toggle-mute" });
  fireEvent.click(controls.getByRole("button", { name: "Hang up" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hang-up" });
  // The conversations open the list under the creature; picking one switches the call.
  fireEvent.click(controls.getByRole("button", { name: "Conversations (3)" }));
  expect(card).toHaveAttribute("data-panel", "conversations");
  expect(controls.getByRole("button", { name: "Conversations (3)" })).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(within(document.querySelector(".avatar-compact .card-panel")! as HTMLElement).getByText("brand/web"));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-brand" });
  // ⋯: the devices, open Sidevoice, the card's settings, hide.
  fireEvent.click(controls.getByRole("button", { name: "More options" }));
  expect(card).toHaveAttribute("data-panel", "more");
  const more = within(screen.getByRole("group", { name: "More options" }));
  fireEvent.click(more.getByRole("button", { name: "Open Sidevoice" }));
  expect(host.run).toHaveBeenCalledWith({ command: "open-app" });
  fireEvent.click(more.getByRole("button", { name: "Hide for this call" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hide" });
});

test("the orbit: the call's conversation at the top and its neighbours either side, each switching the call to it", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit");
  const host = page("avatar");
  const ring = within(screen.getByRole("group", { name: "Conversations" }));
  expect(ring.getByRole("button", { name: "Conversations (3)" })).toHaveAttribute("aria-current", "true");
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(ring.getByRole("button", { name: "docs" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-docs" });
  // Each at its angle from the call's (at the top, 270°), 40° apart: the next in the list to the right, the one before to the left.
  const angle = (name: string) => (ring.getByRole("button", { name }).closest(".avatar-orbit-item") as HTMLElement).style.getPropertyValue("--a");
  expect([angle("Conversations (3)"), angle("brand/web"), angle("docs")]).toEqual(["270deg", "310deg", "230deg"]);
  // Three: all on the arc, no count on the top.
  expect(document.querySelector(".avatar-orbit-count")).toBeNull();
});

test("the orbit with many conversations: an open arc of three, the next ones waiting unseen past its ends, the count on the top", () => {
  const many = Array.from({ length: 12 }, (_, index) => row("t-" + index, { title: "conversation " + index, selected: index === 5 }));
  applyCardAvatar(root, "orbit");
  page("avatar", { call: cardSnapshot({ participants: many, conversation: "t-5" }) });
  const items = [...document.querySelectorAll<HTMLElement>(".avatar-orbit-item")];
  // Only the arc (4, 5, 6) and one past each end (3, 7) are drawn.
  expect(items.map((item) => item.style.getPropertyValue("--a"))).toEqual(["190deg", "230deg", "270deg", "310deg", "350deg"]);
  const ring = within(screen.getByRole("group", { name: "Conversations" }));
  expect(ring.getByRole("button", { name: "conversation 4" })).toBeEnabled();
  expect(ring.getByRole("button", { name: "conversation 6" })).toBeEnabled();
  // Past the ends: hidden from assistive technology and out of reach.
  expect(ring.queryByRole("button", { name: "conversation 3" })).toBeNull();
  expect(items[0]).toHaveAttribute("aria-hidden", "true");
  expect(items[0].querySelector("button")).toBeDisabled();
  // The top: the whole list, its count on it.
  expect(ring.getByRole("button", { name: "Conversations (12)" })).toHaveAttribute("aria-current", "true");
  expect(document.querySelector(".avatar-orbit-count")).toHaveTextContent("12");
  cleanup();
  // Wrapping round the list: the call on the first, its neighbours the last and the second.
  page("avatar", { call: cardSnapshot({ participants: many.map((one, index) => ({ ...one, selected: index === 0 })), conversation: "t-0" }) });
  const left = document.querySelector<HTMLElement>(".avatar-orbit-item[style*='230deg'] button")!;
  expect(left).toHaveAccessibleName("conversation 11");
});

test("Tab into the folded controls brings them out; Escape puts them away; a press on an open panel's toggle does not close it first", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "rails");
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const mute = screen.getByRole("button", { name: "Mute" });
  // Keyboard focus (the input modality's own: a key pressed before it).
  fireEvent.keyDown(document, { key: "Tab" });
  act(() => { mute.focus(); });
  expect(card).toHaveAttribute("data-expanded");
  fireEvent.keyDown(document, { key: "Escape" });
  act(() => { vi.advanceTimersByTime(600); });
  expect(card).not.toHaveAttribute("data-expanded");
  // A panel open, a press on its own toggle: the press leaves it to the click, which closes it once.
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const more = screen.getByRole("button", { name: "More options" });
  fireEvent.click(more);
  expect(card).toHaveAttribute("data-panel", "more");
  fireEvent.pointerDown(more);
  expect(card).toHaveAttribute("data-panel", "more");
  fireEvent.click(more);
  expect(card).not.toHaveAttribute("data-panel");
});

test("a tap on the creature (a touch, no hover) brings the controls out, the next puts them away; a mouse press does not", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit");
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const figure = document.querySelector(".avatar-figure")!;
  // jsdom's pointer events carry no pointer type or id of their own: given here, as a browser's would.
  const pointer = (kind: "pointerDown" | "pointerUp", pointerType: string) => {
    const event = createEvent[kind](figure, { button: 0, screenX: 10, screenY: 10 });
    Object.defineProperties(event, { pointerType: { value: pointerType }, pointerId: { value: 1 } });
    fireEvent(figure, event);
  };
  const tap = (pointerType: string) => { pointer("pointerDown", pointerType); pointer("pointerUp", pointerType); };
  tap("mouse");
  expect(card).not.toHaveAttribute("data-expanded");
  tap("touch");
  expect(card).toHaveAttribute("data-expanded");
  tap("touch");
  act(() => { vi.advanceTimersByTime(600); });
  expect(card).not.toHaveAttribute("data-expanded");
});

test("the muted mark sits where the open decision puts it, for the eye only; none while the microphone is on", () => {
  for (const at of CARD_MUTED_MARKS) {
    applyCardMuted(root, at);
    page("avatar", { call: cardSnapshot({ participants: ROWS, micEnabled: false }) });
    const mark = document.querySelector(".avatar-figure .avatar-muted")!;
    expect(mark).toHaveAttribute("data-at", at);
    expect(mark).toHaveAttribute("aria-hidden", "true");
    cleanup();
  }
  page("avatar");
  expect(document.querySelector(".avatar-muted")).toBeNull();
});
