import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CallCard, CLICK_GUARD_MS, sideFor } from "./CallCard";
import { createCardRoom } from "./card-room";
import type { CallControlsHost, CallControlsState } from "./host";
import { RoomProvider } from "../app/RoomProvider";
import { FLOATING_CARD_KEY, type CardFormat } from "../state/floating-card";
import { applyCardConversations, applyCardMuted, applyCardTranscript, CARD_CONVERSATIONS, CARD_MUTED_MARKS, CARD_TRANSCRIPT } from "../lib/card-avatar";
import { setCaptions } from "../state/captions";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore } from "../state/room-store";
import { translator } from "../i18n/translator";

vi.mock("../services/room-session-controller.js", () => ({}));

/* The floating card's avatar format: its controls on a ring round the creature (decided: D3b's four over its head and four under it;
 * open, lib/card-avatar.ts: where the transcript's button goes and how the conversations show), what it opens beside it, unreachable
 * the WANTED poster; and where what opens from any format goes (open-side.ts, decided). The card drawn as its page draws it, on a host
 * that records commands. */

const ROWS = [row("t-web", { title: "sidevoice-web", selected: true }), row("t-brand", { title: "brand/web" }), row("t-docs", { title: "docs" })];
/** Many conversations, the call on the first. */
const MANY = Array.from({ length: 8 }, (_, index) => row("t-" + index, { title: "conversation " + index, selected: index === 0 }));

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
  applyCardTranscript(root, "over");
  applyCardMuted(root, "foot");
  applyCardConversations(root, "list");
  setCaptions(true);
  vi.useRealTimers();
});
const opens = () => document.querySelector(".floating-card")!.getAttribute("data-open");
const ring = () => [...document.querySelectorAll<HTMLElement>(".avatar-controls > .avatar-control")];
const angle = (control: string) => document.querySelector<HTMLElement>(`.avatar-controls > .avatar-control[data-control=${control}]`)?.style.getPropertyValue("--a");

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
  // The avatar needs only its captions' room under it (its controls are on the creature, its panels beside it): 130px is enough.
  page("avatar", { place: lower, room: { left: 0, right: 0, below: 130, above: 600 } });
  expect(opens()).toBe("down");
});

test.each(CARD_TRANSCRIPT)("transcript %s: the ring's four over the head and four under it, and the transcript's button where it goes; they act", (transcript) => {
  vi.useFakeTimers();
  applyCardTranscript(root, transcript);
  const host = page("avatar");
  const card = document.querySelector(".floating-card")!;
  const group = screen.getByRole("group", { name: "Call controls" });
  expect(group).toHaveAttribute("data-transcript", transcript);
  const over = ring().filter((item) => { const a = parseFloat(item.style.getPropertyValue("--a")); return a > 180; }).map((item) => item.dataset.control);
  const under = ring().filter((item) => parseFloat(item.style.getPropertyValue("--a")) < 180).map((item) => item.dataset.control);
  expect(over).toEqual({ over: ["conversations", "openApp", "transcript", "settings", "close"], under: ["conversations", "openApp", "settings", "close"],
    gear: ["conversations", "openApp", "transcript", "close"] }[transcript]);
  expect(under).toEqual(transcript === "under" ? ["mute", "captions", "transcript", "skip", "hangup"] : ["mute", "captions", "skip", "hangup"]);
  const controls = within(group);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(controls.getByRole("button", { name: "Mute" }));
  expect(host.run).toHaveBeenCalledWith({ command: "toggle-mute" });
  fireEvent.click(controls.getByRole("button", { name: "Hang up" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hang-up" });
  fireEvent.click(controls.getByRole("button", { name: "Hide for this call" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hide" });
  if (transcript !== "gear") {
    fireEvent.click(controls.getByRole("button", { name: "Floating card settings" }));
    expect(host.run).toHaveBeenCalledWith({ command: "open-settings" });
  } else expect(controls.queryByRole("button", { name: "Floating card settings" })).toBeNull();
  // The list opens beside the creature; picking one switches the call.
  fireEvent.click(controls.getByRole("button", { name: "Conversations (3)" }));
  expect(card).toHaveAttribute("data-panel", "conversations");
  fireEvent.click(within(document.querySelector(".avatar-side .card-panel")! as HTMLElement).getByText("brand/web"));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-brand" });
  // Back to the call: Sidevoice's window on the call, whatever was open on the card closing.
  fireEvent.click(controls.getByRole("button", { name: "Show transcript" }));
  expect(card).toHaveAttribute("data-panel", "transcript");
  fireEvent.click(controls.getByRole("button", { name: "Open Sidevoice" }));
  expect(host.run).toHaveBeenCalledWith({ command: "open-app" });
  expect(card).not.toHaveAttribute("data-panel");
});

test("the ring's places: neighbours 31° apart or more (no two buttons touch at any size), with every transcript place and conversations display", () => {
  for (const transcript of CARD_TRANSCRIPT) for (const display of CARD_CONVERSATIONS) {
    applyCardTranscript(root, transcript);
    applyCardConversations(root, display);
    page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
    const angles = ring().map((item) => (parseFloat(item.style.getPropertyValue("--a")) + 360) % 360).sort((x, y) => x - y);
    const gaps = angles.map((value, index) => ((angles[(index + 1) % angles.length] - value) + 360) % 360);
    expect(Math.min(...gaps), transcript + " " + display).toBeGreaterThanOrEqual(31);
    cleanup();
  }
});

test("the transcript opens beside the card: the room's own messages under the transcript's head; its button and its × close it, a press in it does not", () => {
  vi.useFakeTimers();
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const button = screen.getByRole("button", { name: "Show transcript" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button);
  expect(card).toHaveAttribute("data-panel", "transcript");
  const panel = document.querySelector<HTMLElement>(".avatar-side .card-panel-card .card-transcript")!;
  expect(panel).toHaveAttribute("aria-label", "Transcript");
  expect(panel.querySelector("#messages[role=log]")).not.toBeNull();
  expect(screen.getByRole("button", { name: "Hide transcript" })).toHaveClass("ui-icon-button--on");
  fireEvent.pointerDown(panel.querySelector("#messages")!);
  expect(card).toHaveAttribute("data-panel", "transcript");
  fireEvent.click(within(panel).getByRole("button", { name: "Close transcript" }));
  expect(card).not.toHaveAttribute("data-panel");
  fireEvent.click(screen.getByRole("button", { name: "Show transcript" }));
  fireEvent.click(screen.getByRole("button", { name: "Hide transcript" }));
  expect(card).not.toHaveAttribute("data-panel");
});

test("Tab into the folded ring brings it out; Escape closes an open panel first, then puts it away; a press on an open panel's toggle does not close it first", () => {
  vi.useFakeTimers();
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const mute = screen.getByRole("button", { name: "Mute" });
  fireEvent.keyDown(document, { key: "Tab" });
  act(() => { mute.focus(); });
  expect(card).toHaveAttribute("data-expanded");
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const list = screen.getByRole("button", { name: "Conversations (3)" });
  fireEvent.click(list);
  expect(card).toHaveAttribute("data-panel", "conversations");
  fireEvent.pointerDown(list);
  expect(card).toHaveAttribute("data-panel", "conversations");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(card).not.toHaveAttribute("data-panel");
  expect(card).toHaveAttribute("data-expanded");
  fireEvent.keyDown(document, { key: "Escape" });
  act(() => { vi.advanceTimersByTime(600); });
  expect(card).not.toHaveAttribute("data-expanded");
});

test("a tap on the creature (a touch, no hover) brings the ring out, the next puts it away; a mouse press does not", () => {
  vi.useFakeTimers();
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

test("a click or tap outside the card puts the ring away and closes what is open; the app's \"always\" keeps it out", () => {
  vi.useFakeTimers();
  page("avatar");
  const card = document.querySelector(".floating-card")!;
  const figure = document.querySelector(".avatar-figure")!;
  const touch = (kind: "pointerDown" | "pointerUp") => {
    const event = createEvent[kind](figure, { button: 0, screenX: 10, screenY: 10 });
    Object.defineProperties(event, { pointerType: { value: "touch" }, pointerId: { value: 1 } });
    fireEvent(figure, event);
  };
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
  // The app's count of clicks elsewhere does the same; with "always" the ring stays out, the panel closes.
  const listeners: Array<(state: CallControlsState) => void> = [];
  localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format: "avatar", size: "m" }));
  let state: CallControlsState = { call: cardSnapshot({ participants: ROWS }), level: 0, pointerInside: null, alwaysExpanded: true, muteShortcut: "", outsideClicks: 0 };
  const host: CallControlsHost = { subscribe: (listener) => { listeners.push(listener); listener(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn() };
  const room = createCardRoom((command) => host.run(command));
  render(<RoomProvider store={room.store} runtime={false}><CallCard host={{ ...host, subscribe: (listener) => host.subscribe((next) => { room.apply(next); listener(next); }) }} t={translator("en")} /></RoomProvider>);
  const always = document.querySelector(".floating-card")!;
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "Show transcript" }));
  expect(always).toHaveAttribute("data-panel", "transcript");
  state = { ...state, outsideClicks: 1 };
  act(() => { for (const listener of listeners) listener(state); });
  expect(always).not.toHaveAttribute("data-panel");
  act(() => { vi.advanceTimersByTime(600); });
  expect(always).toHaveAttribute("data-expanded");
});

test("a control that is on wears the dock's colours, never the tonal's ochre: a panel open in the accent, muted in the danger's soft fill; captions by their icon", () => {
  vi.useFakeTimers();
  setCaptions(false);
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true, micEnabled: false }) });
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const controls = within(screen.getByRole("group", { name: "Call controls" }));
  const list = controls.getByRole("button", { name: "Conversations (8)" });
  fireEvent.click(list);
  expect(list).toHaveClass("ui-icon-button--on");
  expect(controls.getByRole("button", { name: "Unmute" })).toHaveClass("ui-icon-button--on", "ui-button--danger-text");
  fireEvent.click(controls.getByRole("button", { name: "Show captions" }));
  expect(controls.getByRole("button", { name: "Hide captions" })).not.toHaveClass("ui-icon-button--on");
  expect(document.querySelector(".avatar-controls .ui-button--tonal")).toBeNull();
});

test("the muted mark sits where the open decision puts it, for the eye only, on the creature and on the WANTED poster alike; none while the microphone is on", () => {
  const room = createRoomStore();
  room.patch({ ws: {}, sessionId: "s1", callNode: "fp-1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
    people: [{ thread_id: "t-web", title: "sidevoice-web", available: false, node: "fp-1", reach: { state: "offline" } }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }] } as never);
  const offline = { ...room.getState().callCard, version: 2, since: 1, micEnabled: false };
  for (const at of CARD_MUTED_MARKS) {
    applyCardMuted(root, at);
    for (const call of [cardSnapshot({ participants: ROWS, micEnabled: false }), offline]) {
      page("avatar", { call });
      const mark = document.querySelector(".avatar-figure .avatar-muted")!;
      expect(mark, at).toHaveAttribute("data-at", at);
      expect(mark, at).toHaveAttribute("aria-hidden", "true");
      cleanup();
    }
  }
  page("avatar");
  expect(document.querySelector(".avatar-muted")).toBeNull();
});

test("can't reach the agent: the WANTED poster in the creature's place (reconnecting keeps it), said politely; reconnecting alone draws nothing on the creature", () => {
  const room = createRoomStore();
  room.patch({ ws: {}, sessionId: "s1", callNode: "fp-1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
    people: [{ thread_id: "t-web", title: "sidevoice-web", available: false, node: "fp-1", reach: { state: "offline" } }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }] } as never);
  const offline = { ...room.getState().callCard, version: 2, since: 1 };
  page("avatar", { call: offline });
  expect(document.querySelector(".avatar-card")).toHaveAttribute("data-away", "offline");
  expect(document.querySelector(".avatar-card")).toHaveAttribute("data-wanted");
  expect(document.querySelector(".avatar-figure .avatar-wanted[role=img] canvas")).not.toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Offline");
  cleanup();
  page("avatar", { call: { ...offline, busy: true, busyReason: "reconnecting" } });
  expect(document.querySelector(".avatar-card")).toHaveAttribute("data-away", "reconnecting");
  expect(document.querySelector(".avatar-figure .avatar-wanted")).not.toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Reconnecting…");
  cleanup();
  page("avatar", { call: cardSnapshot({ participants: ROWS, busy: true, busyReason: "reconnecting" }) });
  expect(document.querySelector(".avatar-card")).not.toHaveAttribute("data-wanted");
  expect(document.querySelector(".avatar-figure .sv-avatar")).not.toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Reconnecting…");
});

test("a pill over the head has the middle to itself: back to the call and × on the upper flanks, the rest round the feet", () => {
  applyCardConversations(root, "stack");
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  expect([angle("openApp"), angle("close")]).toEqual(["205deg", "335deg"]);
  expect(angle("conversations")).toBeUndefined();
  expect(ring().filter((item) => parseFloat(item.style.getPropertyValue("--a")) < 180).map((item) => item.dataset.control))
    .toEqual(["mute", "captions", "transcript", "skip", "hangup", "settings"]);
});

test("stack: one pill over the head, the connected creatures in it, their count past three; the whole pill opens the list", () => {
  vi.useFakeTimers();
  applyCardConversations(root, "stack");
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  const pill = within(screen.getByRole("group", { name: "Conversations" })).getByRole("button", { name: "Conversations (8)" });
  expect(pill).toHaveAttribute("aria-haspopup", "dialog");
  expect(pill.querySelectorAll(".avatar-stack-face")).toHaveLength(3);
  expect(pill.querySelector(".avatar-stack-more")).toHaveTextContent("+4");
  expect(within(screen.getByRole("group", { name: "Conversations" })).getAllByRole("button")).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(pill);
  expect(document.querySelector(".floating-card")).toHaveAttribute("data-panel", "conversations");
  expect(pill).toHaveAttribute("aria-expanded", "true");
});

test("faces in one pill: the next two connected creatures, each switching the call, and the list's button at its end with the count", () => {
  vi.useFakeTimers();
  applyCardConversations(root, "pill");
  const host = page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  const pill = within(screen.getByRole("group", { name: "Conversations" }));
  expect(pill.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["conversation 1", "conversation 2", "Conversations (8)"]);
  expect(document.querySelector(".avatar-facepill .avatar-orbit-count")).toHaveTextContent("8");
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(pill.getByRole("button", { name: "conversation 2" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-2" });
});

test("what the ring opens opens beside it: on its left while the screen has room there, on its right at the left edge; at rest nothing changes", () => {
  expect(sideFor(undefined, "m")).toBe("left");
  expect(sideFor({ left: 400, right: 0 }, "m")).toBe("left");
  expect(sideFor({ left: 40, right: 600 }, "m")).toBe("right");
  expect(sideFor({ left: 40, right: 20 }, "m")).toBe("left");
  vi.useFakeTimers();
  for (const [room, side] of [[{ left: 600, right: 600, below: 600, above: 0 }, "left"], [{ left: 10, right: 600, below: 600, above: 0 }, "right"]] as const) {
    page("avatar", { room });
    const card = document.querySelector(".floating-card")!;
    expect(card).not.toHaveAttribute("data-list");
    expect(document.querySelector(".avatar-side")).toBeNull();
    act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
    fireEvent.click(screen.getByRole("button", { name: "Conversations (3)" }));
    expect(card).toHaveAttribute("data-list", side);
    expect(document.querySelector(`.avatar-side[data-at=${side}] .card-panel.conversations`)).not.toBeNull();
    // A press in it is in the card: the list stays until a row is picked.
    fireEvent.pointerDown(screen.getByText("docs"));
    expect(card).toHaveAttribute("data-panel", "conversations");
    cleanup();
  }
});
