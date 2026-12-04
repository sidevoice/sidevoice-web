import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CallCard, CLICK_GUARD_MS } from "./CallCard";
import { createCardRoom } from "./card-room";
import type { CallControlsHost, CallControlsState } from "./host";
import { RoomProvider } from "../app/RoomProvider";
import { FLOATING_CARD_KEY, type CardFormat } from "../state/floating-card";
import { applyCardAvatar, applyCardConversations, applyCardList, applyCardMuted, applyCardOffline, CARD_MUTED_MARKS, CARD_OFFLINE_LOOKS, D3_FAMILY } from "../lib/card-avatar";
import { sideFor } from "./CallCard";
import { setCaptions } from "../state/captions";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore } from "../state/room-store";
import { translator } from "../i18n/translator";

vi.mock("../services/room-session-controller.js", () => ({}));

/* The floating card's avatar format with its controls on a ring round the creature (lib/card-avatar.ts, open decisions: the D3 family,
 * how the conversations show, where the list opens), and where what opens from any format goes (open-side.ts, decided): the card
 * drawn as its page draws it, on a host that records commands. */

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
  applyCardConversations(root, "variant");
  applyCardList(root, "stack");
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
  applyCardAvatar(root, "orbit-split");
  page("avatar", { place: lower, room: { left: 0, right: 0, below: 130, above: 600 } });
  expect(opens()).toBe("down");
});

test.each(D3_FAMILY)("%s: the controls on the ring, named, in place of the compact card; back to the call in every one; they act", (look) => {
  vi.useFakeTimers();
  applyCardAvatar(root, look);
  const host = page("avatar");
  const card = document.querySelector(".floating-card")!;
  expect(card).toHaveAttribute("data-avatar-look", look);
  expect(document.querySelector(".compact-card")).toBeNull();
  const group = screen.getByRole("group", { name: "Call controls" });
  expect(group).toHaveAttribute("data-look", look);
  const controls = within(group);
  for (const name of ["Mute", /^(Show|Hide) captions$/, "Skip what is playing", "Hang up", "Hide for this call", "Open Sidevoice"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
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
  // Back to the call: Sidevoice's window on the call, whatever was open on the card closing.
  fireEvent.click(controls.getByRole("button", { name: "Conversations (3)" }));
  fireEvent.click(controls.getByRole("button", { name: "Open Sidevoice" }));
  expect(host.run).toHaveBeenCalledWith({ command: "open-app" });
  expect(card).not.toHaveAttribute("data-panel");
});

test("the ring's places: every pair of neighbours 34° or more apart in each variant's own, and with a display picked apart from it", () => {
  for (const display of ["variant", "faces", "list", "stack"] as const) {
    applyCardConversations(root, display);
    for (const look of D3_FAMILY) {
      applyCardAvatar(root, look);
      page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
      const angles = [...document.querySelectorAll<HTMLElement>(".avatar-controls > .avatar-control")].map((item) => (parseFloat(item.style.getPropertyValue("--a")) + 360) % 360).sort((x, y) => x - y);
      const gaps = angles.map((angle, index) => ((angles[(index + 1) % angles.length] - angle) + 360) % 360);
      expect(Math.min(...gaps), look + " " + display).toBeGreaterThanOrEqual(34);
      cleanup();
    }
  }
});

test("D3: the list's button at the top of the arc over the head, the call's neighbours either side, each switching the call", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split");
  const host = page("avatar");
  const ring = within(screen.getByRole("group", { name: "Conversations" }));
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const angle = (name: string | RegExp) => (ring.getByRole("button", { name }).closest(".avatar-control") as HTMLElement).style.getPropertyValue("--a");
  expect([angle("Conversations (3)"), angle("brand/web"), angle("docs")]).toEqual(["270deg", "306deg", "234deg"]);
  // The call's own waits under the list's button, unseen and out of reach.
  expect(ring.queryByRole("button", { name: "sidevoice-web" })).toBeNull();
  fireEvent.click(ring.getByRole("button", { name: "brand/web" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-brand" });
});

test("D3 with many conversations: an open arc of three, the next ones waiting unseen past its ends, the count on the list's button", () => {
  const many = Array.from({ length: 12 }, (_, index) => row("t-" + index, { title: "conversation " + index, selected: index === 5 }));
  applyCardAvatar(root, "orbit-split");
  page("avatar", { call: cardSnapshot({ participants: many, conversation: "t-5" }) });
  const items = [...document.querySelectorAll<HTMLElement>(".avatar-orbit-item")];
  expect(items.map((item) => item.style.getPropertyValue("--a"))).toEqual(["198deg", "234deg", "270deg", "306deg", "342deg"]);
  const ring = within(screen.getByRole("group", { name: "Conversations" }));
  expect(ring.getByRole("button", { name: "conversation 4" })).toBeEnabled();
  expect(ring.queryByRole("button", { name: "conversation 3" })).toBeNull();
  expect(items[0]).toHaveAttribute("aria-hidden", "true");
  expect(document.querySelector(".avatar-orbit-count")).toHaveTextContent("12");
});

test("Tab into the folded controls brings them out; Escape puts them away; a press on an open panel's toggle does not close it first", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split");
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
  applyCardAvatar(root, "orbit-split-card");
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

test.each(D3_FAMILY)("%s: the conversations' list, the microphone, hang up, × and back to the call always on the ring; D3's ⋯ opens devices and settings", (look) => {
  vi.useFakeTimers();
  setCaptions(false);
  applyCardAvatar(root, look);
  const host = page("avatar", look === "orbit-split-faces" ? { call: cardSnapshot({ participants: [...ROWS, ...MANY.slice(1)], canSkip: true }) } : {});
  const card = document.querySelector(".floating-card")!;
  const controls = within(screen.getByRole("group", { name: "Call controls" }));
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  const list = controls.getByRole("button", { name: /^Conversations \(\d+\)$/ });
  expect(list).toHaveAttribute("aria-haspopup", "dialog");
  for (const name of ["Mute", "Hang up", "Hide for this call", "Open Sidevoice", /^(Show|Hide) captions$/, "Skip what is playing"]) expect(controls.getByRole("button", { name })).toBeInTheDocument();
  if (NO_MORE.includes(look)) {
    // No ⋯: nothing grows a panel but the list; D3b keeps the card's settings over the head.
    expect(controls.queryByRole("button", { name: "More options" })).toBeNull();
    if (look === "orbit-split-card") {
      fireEvent.click(controls.getByRole("button", { name: "Floating card settings" }));
      expect(host.run).toHaveBeenCalledWith({ command: "open-settings" });
    }
    return;
  }
  fireEvent.click(controls.getByRole("button", { name: "Hide for this call" }));
  expect(host.run).toHaveBeenCalledWith({ command: "hide" });
  // ⋯'s panel: the devices and the card's settings (back to the call and × are on the ring).
  fireEvent.click(controls.getByRole("button", { name: "More options" }));
  expect(card).toHaveAttribute("data-panel", "more");
  const more = within(screen.getByRole("group", { name: "More options" }));
  expect(more.getAllByRole("button").map((button) => button.textContent)).toEqual(["Microphone and speaker", "Floating card settings"]);
});

test("a control that is on wears the dock's colours, never the tonal's ochre: a list or ⋯ open in the accent, muted in the danger's soft fill; captions by their icon", () => {
  vi.useFakeTimers();
  for (const look of D3_FAMILY) {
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
    fireEvent.click(controls.getByRole("button", { name: "Show captions" }));
    expect(controls.getByRole("button", { name: "Hide captions" }), look).not.toHaveClass("ui-icon-button--on");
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
  applyCardAvatar(root, "orbit-split");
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
  applyCardAvatar(root, "orbit-split");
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
      cleanup();
    }
  }
  // The chip: while away the ring holds only the conversations, back to the call, the microphone, hang up and ×.
  applyCardOffline(root, "chip");
  page("avatar", { call: reconnecting });
  const controls = within(screen.getByRole("group", { name: "Call controls" }));
  expect(controls.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Conversations (3)", "Open Sidevoice", "Mute", "Hang up", "Hide for this call"]);
});

test("D3a: the connected conversations' creatures over the head, two, and the list's button always at the row's end", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split-faces");
  const host = page("avatar");
  // Two others, both connected: both on the row, and the list's button (always on the ring), no count (none hidden).
  const row3 = within(screen.getByRole("group", { name: "Conversations" }));
  expect(row3.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["brand/web", "docs", "Conversations (3)"]);
  expect(document.querySelector(".avatar-orbit-count")).toBeNull();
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

test("a display picked apart from the variant has the row over the head to itself: D3b's settings and × go round, back to the call on the left flank", () => {
  applyCardAvatar(root, "orbit-split-card");
  applyCardConversations(root, "faces");
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  const angle = (control: string) => document.querySelector<HTMLElement>(`.avatar-controls > .avatar-control[data-control=${control}]`)!.style.getPropertyValue("--a");
  expect([angle("openApp"), angle("close"), angle("settings")]).toEqual(["205deg", "335deg", "10deg"]);
  // The list's button is the row's (at its end, some not shown), not the ring's.
  expect(document.querySelector(".avatar-controls > .avatar-control[data-control=conversations]")).toBeNull();
  const row = within(screen.getByRole("group", { name: "Conversations" }));
  expect(row.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["conversation 1", "conversation 2", "Conversations (8)"]);
});

test("stack: one pill over the head, the connected creatures in it, their count past three; the whole pill opens the list", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split");
  applyCardConversations(root, "stack");
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  const pill = within(screen.getByRole("group", { name: "Conversations" })).getByRole("button", { name: "Conversations (8)" });
  expect(pill).toHaveAttribute("aria-haspopup", "dialog");
  expect(pill.querySelectorAll(".avatar-stack-face")).toHaveLength(3);
  expect(pill.querySelector(".avatar-stack-more")).toHaveTextContent("+4");
  // No neighbour buttons of its own: the stack says who is there, the list switches.
  expect(within(screen.getByRole("group", { name: "Conversations" })).getAllByRole("button")).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(pill);
  expect(document.querySelector(".floating-card")).toHaveAttribute("data-panel", "conversations");
  expect(pill).toHaveAttribute("aria-expanded", "true");
});

test("expand and list: the list's button alone in the row's middle; expand keeps two connected faces folded under it, to fan out", () => {
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split-faces");
  applyCardConversations(root, "expand");
  const host = page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  const row = within(screen.getByRole("group", { name: "Conversations" }));
  expect(row.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["conversation 1", "conversation 2", "Conversations (8)"]);
  const fanned = [...document.querySelectorAll<HTMLElement>(".avatar-expand-item")].map((item) => [item.style.getPropertyValue("--x"), item.style.getPropertyValue("--fan-x")]);
  expect(fanned).toEqual([["0", "-0.65"], ["0", "0.65"]]);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(row.getByRole("button", { name: "conversation 2" }));
  expect(host.run).toHaveBeenCalledWith({ command: "select-participant", threadId: "t-2" });
  cleanup();
  applyCardConversations(root, "list");
  page("avatar", { call: cardSnapshot({ participants: MANY, canSkip: true }) });
  expect(within(screen.getByRole("group", { name: "Conversations" })).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Conversations (8)"]);
});

test("the list beside the creature: on its left while the screen has room there, on its right at the left edge; at rest nothing changes", () => {
  expect(sideFor(undefined, "m")).toBe("left");
  expect(sideFor({ left: 400, right: 0 }, "m")).toBe("left");
  expect(sideFor({ left: 40, right: 600 }, "m")).toBe("right");
  expect(sideFor({ left: 40, right: 20 }, "m")).toBe("left");
  vi.useFakeTimers();
  applyCardAvatar(root, "orbit-split-card");
  applyCardList(root, "side");
  for (const [room, side] of [[{ left: 600, right: 600, below: 600, above: 0 }, "left"], [{ left: 10, right: 600, below: 600, above: 0 }, "right"]] as const) {
    page("avatar", { room });
    const card = document.querySelector(".floating-card")!;
    expect(card).not.toHaveAttribute("data-list");
    expect(document.querySelector(".avatar-side")).toBeNull();
    act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
    fireEvent.click(screen.getByRole("button", { name: "Conversations (3)" }));
    expect(card).toHaveAttribute("data-list", side);
    // In its own slot beside the creature, none under it.
    expect(document.querySelector(`.avatar-side[data-at=${side}] .card-panel.conversations`)).not.toBeNull();
    expect(document.querySelector(".avatar-compact .card-panel")).toBeNull();
    // A press in it is in the card: the list stays until a row is picked.
    fireEvent.pointerDown(screen.getByText("docs"));
    expect(card).toHaveAttribute("data-panel", "conversations");
    cleanup();
  }
});
