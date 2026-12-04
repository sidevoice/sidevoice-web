import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CallCard, CLICK_GUARD_MS } from "./CallCard";
import { createCardRoom } from "./card-room";
import type { CallControlsHost, CallControlsState } from "./host";
import { RoomProvider } from "../app/RoomProvider";
import { FLOATING_CARD_KEY, type CardFormat } from "../state/floating-card";
import { applyCardAvatar, applyCardMuted, applyCardOffline, CARD_MUTED_MARKS, CARD_OFFLINE_LOOKS, ORBIT_ITERATIONS } from "../lib/card-avatar";
import { stripSlot } from "./AvatarControls";
import { setCaptions } from "../state/captions";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore } from "../state/room-store";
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
  applyCardOffline(root, "today");
  setCaptions(true);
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

/** The first four options (A, B, C, D); the orbit's iterations (D2–D5) have tests of their own below. */
const OPTIONS = ["arc", "pill", "rails", "orbit"] as const;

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

/** D3's variants have no ⋯ (operator, 2026-12-04). */
const NO_MORE = ["orbit-split-faces", "orbit-split-card", "orbit-split-mix"];
/** Many conversations, the call on the first: D3a shows its list's button only where some are not on its row. */
const MANY = Array.from({ length: 8 }, (_, index) => row("t-" + index, { title: "conversation " + index, selected: index === 0 }));

test.each(ORBIT_ITERATIONS)("%s: the conversations' list, the microphone, hang up and × are always on the ring; ⋯ opens the rest", (look) => {
  vi.useFakeTimers();
  setCaptions(false);
  applyCardAvatar(root, look);
  const host = page("avatar", look === "orbit-split-faces" ? { call: cardSnapshot({ participants: [...ROWS, ...MANY.slice(1)], canSkip: true }) } : {});
  const card = document.querySelector(".floating-card")!;
  const controls = within(screen.getByRole("group", { name: "Call controls" }));
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  // Always there, whatever the option: the whole list (a dialog), the microphone, hang up, × (hide for this call).
  const list = controls.getByRole("button", { name: /^Conversations \(\d+\)$/ });
  expect(list).toHaveAttribute("aria-haspopup", "dialog");
  for (const name of ["Mute", "Hang up", "Hide for this call"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
  if (NO_MORE.includes(look)) {
    // No ⋯: nothing grows a panel but the list; D3b keeps the card's settings over the head.
    expect(controls.queryByRole("button", { name: "More options" })).toBeNull();
    if (look === "orbit-split-card") {
      fireEvent.click(controls.getByRole("button", { name: "Floating card settings" }));
      expect(host.run).toHaveBeenCalledWith({ command: "open-settings" });
    }
    for (const name of [/^(Show|Hide) captions$/, "Skip what is playing"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
    return;
  }
  expect(controls.getByRole("button", { name: "More options" })).toBeInTheDocument();
  fireEvent.click(controls.getByRole("button", { name: "Hide for this call" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hide" });
  fireEvent.click(list);
  expect(card).toHaveAttribute("data-panel", "conversations");
  fireEvent.click(within(document.querySelector(".avatar-compact .card-panel")! as HTMLElement).getByText("docs"));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-docs" });
  if (look === "orbit-bloom") {
    // D4: captions and skip are ⋯'s, blooming on the ring (out of reach and unheard until then), not a panel under the creature.
    expect(controls.queryByRole("button", { name: "Show captions" })).toBeNull();
    fireEvent.click(controls.getByRole("button", { name: "More options" }));
    expect(card).not.toHaveAttribute("data-panel");
    const bloom = within(screen.getByRole("group", { name: "More options" }));
    // A press in the bloom does not close it: captions turn on and it stays.
    const captions = bloom.getByRole("button", { name: "Show captions" });
    fireEvent.pointerDown(captions);
    fireEvent.click(captions);
    expect(bloom.getByRole("button", { name: "Hide captions" })).toBeInTheDocument();
    fireEvent.click(bloom.getByRole("button", { name: "Open Sidevoice" }));
    expect(host.run).toHaveBeenCalledWith({ command: "open-app" });
    expect(screen.queryByRole("group", { name: "More options" })).toBeNull();
    return;
  }
  for (const name of [/^(Show|Hide) captions$/, "Skip what is playing"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
  // ⋯'s panel leaves hide out: × is on the ring.
  fireEvent.click(controls.getByRole("button", { name: "More options" }));
  expect(card).toHaveAttribute("data-panel", "more");
  const more = within(screen.getByRole("group", { name: "More options" }));
  expect(more.getByRole("button", { name: "Open Sidevoice" })).toBeInTheDocument();
  expect(more.queryByRole("button", { name: "Hide for this call" })).toBeNull();
});

test("D3: the list's button at the top of the arc over the head, the call's neighbours either side, each switching the call", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split");
  const host = page("avatar");
  const ring = within(screen.getByRole("group", { name: "Conversations" }));
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const angle = (name: string | RegExp) => (ring.getByRole("button", { name }).closest(".avatar-control") as HTMLElement).style.getPropertyValue("--a");
  expect([angle("Conversations (3)"), angle("brand/web"), angle("docs")]).toEqual(["270deg", "310deg", "230deg"]);
  // The call's own waits under the list's button, unseen and out of reach.
  expect(ring.queryByRole("button", { name: "sidevoice-web" })).toBeNull();
  fireEvent.click(ring.getByRole("button", { name: "brand/web" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-brand" });
});

test("D5: the strip over the head — the list's button, then the next three; the ones before wait under the button, the next ones at its end", () => {
  // 12 conversations, the call on the sixth: the next three on the strip, three more waiting at its end, three before it under the button.
  expect(Array.from({ length: 12 }, (_, index) => stripSlot(index, 5, 12))).toEqual([null, null, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]);
  // Few: the ones after the call come first.
  expect([0, 1, 2].map((index) => stripSlot(index, 0, 3))).toEqual([0, 1, 2]);
  const many = Array.from({ length: 12 }, (_, index) => row("t-" + index, { title: "conversation " + index, selected: index === 5 }));
  applyCardAvatar(root, "orbit-strip");
  page("avatar", { call: cardSnapshot({ participants: many, conversation: "t-5" }) });
  const strip = within(screen.getByRole("group", { name: "Conversations" }));
  expect(["conversation 6", "conversation 7", "conversation 8"].map((name) => strip.getByRole("button", { name }).closest(".avatar-control")!.getAttribute("style")))
    .toEqual(["--x: -0.3333333333333333; --y: -1; --d: 30ms;", "--x: 0.3333333333333333; --y: -1; --d: 60ms;", "--x: 1; --y: -1; --d: 90ms;"]);
  expect(strip.queryByRole("button", { name: "conversation 9" })).toBeNull();
  expect(strip.getByRole("button", { name: "Conversations (12)" })).toBeInTheDocument();
  expect(document.querySelector(".avatar-orbit-count")).toHaveTextContent("12");
});

test("a control that is on wears the dock's colours, never the tonal's ochre: a list or ⋯ open in the accent, muted in the danger's soft fill; captions by their icon", () => {
  vi.useFakeTimers();
  for (const look of [...OPTIONS, ...ORBIT_ITERATIONS]) {
    setCaptions(false);
    applyCardAvatar(root, look);
    page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true, micEnabled: false }) });
    act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
    const controls = within(screen.getByRole("group", { name: "Call controls" }));
    const list = controls.getByRole("button", { name: "Conversations (8)" });
    fireEvent.click(list);
    expect(list, look).toHaveClass("ui-icon-button--on");
    const mute = controls.getByRole("button", { name: "Unmute" });
    expect(mute, look).toHaveClass("ui-icon-button--on", "ui-button--danger-text");
    if (look !== "orbit-bloom") {
      fireEvent.click(controls.getByRole("button", { name: "Show captions" }));
      expect(controls.getByRole("button", { name: "Hide captions" }), look).not.toHaveClass("ui-icon-button--on");
    }
    if (!NO_MORE.includes(look)) {
      fireEvent.click(controls.getByRole("button", { name: "More options" }));
      expect(controls.getByRole("button", { name: "More options" }), look).toHaveClass("ui-icon-button--on");
    }
    expect(document.querySelector(".avatar-controls .ui-button--tonal"), look).toBeNull();
    cleanup();
  }
});

test("a click or tap outside the card puts the controls away and closes what is open; the app's \"always\" keeps them out", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-arc");
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const figure = document.querySelector(".avatar-figure")!;
  const touch = (kind: "pointerDown" | "pointerUp") => {
    const event = createEvent[kind](figure, { button: 0, screenX: 10, screenY: 10 });
    Object.defineProperties(event, { pointerType: { value: "touch" }, pointerId: { value: 1 } });
    fireEvent(figure, event);
  };
  // A tap holds them out; a press anywhere outside puts them away at once.
  touch("pointerDown"); touch("pointerUp");
  expect(card).toHaveAttribute("data-expanded");
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "Conversations (3)" }));
  expect(card).toHaveAttribute("data-panel", "conversations");
  fireEvent.pointerDown(document.body);
  expect(card).not.toHaveAttribute("data-panel");
  expect(card).not.toHaveAttribute("data-expanded");
  // A press inside the card is not outside.
  touch("pointerDown"); touch("pointerUp");
  fireEvent.pointerDown(screen.getByRole("button", { name: "Mute" }));
  expect(card).toHaveAttribute("data-expanded");
  cleanup();
  // The app's count of clicks elsewhere does the same; with "always" the controls stay out, the panel closes.
  const listeners: Array<(state: CallControlsState) => void> = [];
  localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format: "avatar", size: "m" }));
  let state: CallControlsState = { call: cardSnapshot({ participants: ROWS }), level: 0, pointerInside: null, alwaysExpanded: true, muteShortcut: "", outsideClicks: 0 };
  const host: CallControlsHost = { subscribe: (listener) => { listeners.push(listener); listener(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn() };
  const room = createCardRoom((command) => host.run(command));
  render(<RoomProvider store={room.store} runtime={false}><CallCard host={{ ...host, subscribe: (listener) => host.subscribe((next) => { room.apply(next); listener(next); }) }} t={translator("en")} /></RoomProvider>);
  const always = document.querySelector(".floating-card")!;
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  expect(always).toHaveAttribute("data-panel", "more");
  state = { ...state, outsideClicks: 1 };
  act(() => { for (const listener of listeners) listener(state); });
  expect(always).not.toHaveAttribute("data-panel");
  act(() => { vi.advanceTimersByTime(600); });
  expect(always).toHaveAttribute("data-expanded");
});

test("Escape closes an open panel first, the controls staying out; the next Escape puts them away", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split");
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const mute = screen.getByRole("button", { name: "Mute" });
  fireEvent.keyDown(document, { key: "Tab" });
  act(() => { mute.focus(); });
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  expect(card).toHaveAttribute("data-panel", "more");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(card).not.toHaveAttribute("data-panel");
  expect(card).toHaveAttribute("data-expanded");
  fireEvent.keyDown(document, { key: "Escape" });
  act(() => { vi.advanceTimersByTime(600); });
  expect(card).not.toHaveAttribute("data-expanded");
});

test("can't reach the agent: today's look says nothing on the creature; the others say it, politely, unreachable or reconnecting", () => {
  // Unreachable as the room projects it (the room's own store, its card view relayed as the app relays it): the call's agent offline.
  const room = createRoomStore();
  room.patch({ ws: {}, sessionId: "s1", callNode: "fp-1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
    people: [{ thread_id: "t-web", title: "sidevoice-web", available: false, node: "fp-1", reach: { state: "offline" } }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }] } as never);
  const offline = { ...room.getState().callCard, version: 2, since: 1 };
  const reconnecting = cardSnapshot({ participants: ROWS, busy: true, busyReason: "reconnecting" });
  applyCardAvatar(root, "orbit-arc");
  for (const look of CARD_OFFLINE_LOOKS) {
    applyCardOffline(root, look);
    for (const [call, words, away] of [[offline, "Offline", "offline"], [reconnecting, "Reconnecting…", "reconnecting"]] as const) {
      page("avatar", { call });
      const avatar = document.querySelector(".avatar-card")!;
      expect(avatar, look).toHaveAttribute("data-away", away);
      const sign = document.querySelector(".avatar-away");
      // Said in a live region that is always there (empty in today's look); the sign itself is for the eye.
      expect(screen.getByRole("status", { hidden: false }), look).toHaveTextContent(look === "today" ? "" : words);
      const poster = look === "wanted" && away === "offline";
      if (look === "today" || poster) expect(sign, look).toBeNull();
      else {
        expect(sign, look).toHaveAttribute("aria-hidden", "true");
        expect(sign, look).toHaveTextContent(words);
      }
      // Unreachable in the wanted look, the stage's poster stands in the creature's place, named as the creature is.
      expect(!!document.querySelector(".avatar-figure .avatar-wanted[role=img] canvas"), look).toBe(poster);
      // Unreachable in a look of its own, the creature is drawn whole (not today's grey face): its mood is not offline.
      if (away === "offline" && !poster) expect(document.querySelector(".avatar-figure .sv-avatar"), look).toHaveAttribute("data-avatar-state", look === "today" ? "offline" : "idle");
      if (look === "asleep" && away === "offline") expect(document.querySelector(".avatar-figure .sv-avatar")).toHaveAttribute("data-idle", "nap");
      cleanup();
    }
  }
  // The chip: while away the ring holds only the conversations, the microphone, hang up and ×.
  applyCardOffline(root, "chip");
  page("avatar", { call: reconnecting });
  const controls = within(screen.getByRole("group", { name: "Call controls" }));
  expect(controls.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Conversations (3)", "Mute", "Hang up", "Hide for this call"]);
});

test("D3a: the connected conversations' creatures over the head, three; past that two and the list's button with the count", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split-faces");
  const host = page("avatar");
  // Two others, both connected: both on the row, no list's button.
  const row3 = within(screen.getByRole("group", { name: "Conversations" }));
  expect(row3.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["brand/web", "docs"]);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(row3.getByRole("button", { name: "docs" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-docs" });
  cleanup();
  // One not connected (offline): two connected faces and the list's button for the rest.
  page("avatar", { call: cardSnapshot({ participants: [...MANY.slice(0, 4), row("t-off", { title: "offline one", available: false, reach: "offline" })] }) });
  const row5 = within(screen.getByRole("group", { name: "Conversations" }));
  expect(row5.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["conversation 1", "conversation 2", "Conversations (5)"]);
  expect(document.querySelector(".avatar-orbit-count")).toHaveTextContent("5");
});

test("D3a and D3c keep their faces while a switch is on (every row says switching): disabled, never leaving the row", () => {
  vi.useFakeTimers();
  const switching = [...ROWS, ...MANY.slice(1, 3)].map((one) => ({ ...one, switching: true }));
  for (const look of ["orbit-split-faces", "orbit-split-mix"] as const) {
    applyCardAvatar(root, look);
    page("avatar", { call: cardSnapshot({ participants: switching, busy: true, busyReason: "switching" }) });
    const faces = within(screen.getByRole("group", { name: "Conversations" })).getAllByRole("button").filter((button) => !/^Conversations/.test(button.getAttribute("aria-label") ?? ""));
    expect(faces.length, look).toBe(2);
    for (const face of faces) expect(face, look).toBeDisabled();
    cleanup();
  }
});

test("D3a: a face picked is the same element gliding into the call's place, the call it leaves the same element coming out", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split-faces");
  localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format: "avatar", size: "m" }));
  const listeners: Array<(state: CallControlsState) => void> = [];
  let state: CallControlsState = { call: cardSnapshot({ participants: ROWS }), level: 0, pointerInside: null, alwaysExpanded: true, muteShortcut: "" };
  const host: CallControlsHost = { subscribe: (listener) => { listeners.push(listener); listener(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn() };
  const room = createCardRoom((command) => host.run(command));
  render(<RoomProvider store={room.store} runtime={false}><CallCard host={{ ...host, subscribe: (listener) => host.subscribe((next) => { room.apply(next); listener(next); }) }} t={translator("en")} /></RoomProvider>);
  const item = (title: string) => document.querySelector<HTMLElement>(`.avatar-strip-item:has(button[aria-label="${title}"])`)!;
  const brand = item("brand/web"), web = item("sidevoice-web");
  expect(web).toHaveAttribute("data-away");
  state = { ...state, call: { ...state.call, conversation: "t-brand", participants: ROWS.map((one) => ({ ...one, selected: one.threadId === "t-brand" })) } };
  act(() => { for (const listener of listeners) listener(state); });
  expect(item("brand/web")).toBe(brand);
  expect(brand).toHaveAttribute("data-away");
  expect(brand.style.getPropertyValue("--x")).toBe("0");
  expect(item("sidevoice-web")).toBe(web);
  expect(web).not.toHaveAttribute("data-away");
});

test("D3c: Tab meets the list's button, then the faces, then ×, as the eye does over the head", () => {
  applyCardAvatar(root, "orbit-split-mix");
  page("avatar", { call: cardSnapshot({ participants: MANY }) });
  const names = within(screen.getByRole("group", { name: "Call controls" })).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
  expect(names.slice(0, 4)).toEqual(["Conversations (8)", "conversation 1", "conversation 2", "Hide for this call"]);
});

test("unreachable and then reconnecting: the creature keeps its offline picture (grey, whole), the sign says reconnecting", () => {
  const room = createRoomStore();
  room.patch({ ws: {}, sessionId: "s1", callNode: "fp-1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
    people: [{ thread_id: "t-web", title: "sidevoice-web", available: false, node: "fp-1", reach: { state: "offline" } }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }] } as never);
  applyCardAvatar(root, "orbit-split");
  applyCardOffline(root, "sign");
  page("avatar", { call: { ...room.getState().callCard, version: 2, since: 1, busy: true, busyReason: "reconnecting" } });
  const avatar = document.querySelector(".avatar-card")!;
  expect(avatar).toHaveAttribute("data-away", "reconnecting");
  expect(avatar).toHaveAttribute("data-creature-away", "sign");
  expect(document.querySelector(".avatar-figure .sv-avatar")).toHaveAttribute("data-avatar-state", "idle");
  expect(document.querySelector(".avatar-away")).toHaveTextContent("Reconnecting…");
});
