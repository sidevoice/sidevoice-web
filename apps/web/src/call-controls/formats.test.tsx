import { act, cleanup, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CallCard, CLICK_GUARD_MS, HIDE_DELAY_MS, SHOW_DELAY_MS } from "./CallCard";
import { createCardRoom } from "./card-room";
import type { CallControlsHost, CallControlsState } from "./host";
import { RoomProvider } from "../app/RoomProvider";
import { createRoomStore } from "../state/room-store";
import { cardFacts, WORKING_SHOWN_AFTER_MS, type SessionFacts } from "../state/room-session-state.js";
import { FLOATING_CARD_KEY } from "../state/floating-card";
import { CARD_MARGIN } from "./card-shell";
import { translator } from "../i18n/translator";
import { litPart } from "../features/call/lit-part";
import { PAGE_MS } from "../features/call/PagedText";
import { AGENT_LINGER_MS, SENT_LEAVING_MS } from "../features/call/speech-reading";

vi.mock("../services/room-session-controller.js", () => ({}));

/* The floating card's formats, drawn as its page draws them: the room's facts relayed through the host (CallCardView
 * .facts) into the card's own store (card-room.ts), the room's own components on it. */

const REPLY = "Okay. I'll start with the login and then look at the cart tests.";
const LOGIN = "fp-1|t-login";
const ROOM: Partial<SessionFacts> = {
  ws: {}, sessionId: "s1", callNode: "fp-1", roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
  people: [{ thread_id: "t-login", title: "Fix the slow login", available: true, node: "fp-1", reach: { state: "listening" } }],
  machineLinks: { "fp-1": { reach: "ok", via: "node" } }, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }] as never,
  botLive: true, karaokeState: { segment: "h-2", from: 20, to: 20 },
  history: [{ segment: "h-2", thread: LOGIN, role: "assistant", text: REPLY, name: "Fix the slow login", time: 1, session: "s1", audio: "playing" }] as never,
};

function page(format: string, extra: Partial<CallControlsState> = {}, roomExtra: Record<string, unknown> = {}, hostExtra: Partial<CallControlsHost> = {}) {
  localStorage.setItem(FLOATING_CARD_KEY, JSON.stringify({ format, size: "m" }));
  const room = createRoomStore();
  act(() => room.patch({ ...ROOM, ...roomExtra }));
  let state: CallControlsState = { call: { ...room.getState().callCard, version: 2, since: 1 }, level: 0, pointerInside: null, alwaysExpanded: false,
    muteShortcut: "", ...extra };
  let push: ((next: CallControlsState) => void) | null = null;
  const host: CallControlsHost = { subscribe: (listener) => { push = listener; listener(state); return () => undefined; }, run: vi.fn(), layout: vi.fn(), drag: vi.fn(), ...hostExtra };
  const card = createCardRoom((command) => host.run(command));
  const wrapped: CallControlsHost = { ...host, subscribe: (listener) => host.subscribe((next) => { card.apply(next); listener(next); }) };
  render(<RoomProvider store={card.store} runtime={false}><CallCard host={wrapped} t={translator("en")} /></RoomProvider>);
  // What the room says next (the call going on): the facts patched, the app relaying the new snapshot to the card.
  return Object.assign(host, { say(next: Record<string, unknown>) {
    act(() => room.patch(next));
    state = { ...state, call: { ...room.getState().callCard, version: 2, since: 1 } };
    act(() => push?.(state));
  },
  /** Where the app says the pointer is: in the card's window or out of it. */
  point(pointerInside: boolean) { state = { ...state, pointerInside }; act(() => push?.(state)); },
  /** The microphone's level the app relays, 0 to 100. */
  hear(level: number) { state = { ...state, level }; act(() => push?.(state)); } });
}

afterEach(() => { localStorage.removeItem(FLOATING_CARD_KEY); vi.useRealTimers(); });

test("the picture is the room's own stage tile and call bar, on the facts the room relays", () => {
  vi.useFakeTimers();
  const host = page("pip");
  expect(document.querySelector(".picture-card .call-stage .stage-tile")).toHaveAttribute("data-mood", "speaking");
  expect(litPart(document.querySelector(".stage-captions .vcap.agent")!).played).toBe("Okay. I'll start with");
  expect(screen.getByText("Laptop")).toBeInTheDocument();
  // The room's call bar, without its ⋮; what it asks the room for goes to the app as the card's commands.
  expect(document.querySelector(".picture-card #call-menu")).toBeNull();
  expect(screen.getByRole("button", { name: "Hide captions" })).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "Skip what is playing" }));
  expect(host.run).toHaveBeenCalledWith({ command: "skip-reply" });
});

test("the picture's call bar was already there when the pointer arrived: a press right then is meant, and lands", () => {
  vi.useFakeTimers();
  const host = page("pip", { pointerInside: false });
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  host.point(true);
  act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 10); });
  fireEvent.click(screen.getByRole("button", { name: "Skip what is playing" }), { detail: 1 });
  expect(host.run).toHaveBeenCalledWith({ command: "skip-reply" });
});

test("the picture appearing under a pointer that was already there: a press just then does nothing, on each appearing; the keyboard's always lands", () => {
  vi.useFakeTimers();
  const host = page("pip", { pointerInside: true });
  const skip = screen.getByRole("button", { name: "Skip what is playing" });
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS - 10); });
  fireEvent.click(skip, { detail: 1 });
  expect(host.run).not.toHaveBeenCalled();
  fireEvent.click(skip, { detail: 0 });
  expect(host.run).toHaveBeenCalledTimes(1);
  act(() => { vi.advanceTimersByTime(20); });
  fireEvent.click(skip, { detail: 1 });
  expect(host.run).toHaveBeenCalledTimes(2);
  // The app keeps the card's page in a hidden window between one showing and the next.
  const visibility = vi.spyOn(document, "visibilityState", "get");
  visibility.mockReturnValue("hidden"); fireEvent(document, new Event("visibilitychange"));
  act(() => { vi.advanceTimersByTime(60_000); });
  visibility.mockReturnValue("visible"); fireEvent(document, new Event("visibilitychange"));
  fireEvent.click(skip, { detail: 1 });
  expect(host.run).toHaveBeenCalledTimes(2);
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  fireEvent.click(skip, { detail: 1 });
  expect(host.run).toHaveBeenCalledTimes(3);
  visibility.mockRestore();
});

test.each(["pip", "card"])("a title cut short opens no tooltip over the card's buttons, and is no stop for Tab: %s", (format) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(120);
  page(format);
  const name = document.querySelector<HTMLElement>(".stage-heading-name > span")!;
  expect(name).toHaveAttribute("data-cut");
  expect(name).not.toHaveAttribute("tabindex");
  act(() => name.focus());
  fireEvent.pointerMove(name, { pointerType: "mouse" });
  expect(screen.queryByRole("tooltip")).toBeNull();
  vi.restoreAllMocks();
});

test("the title card's dock comes out for the keyboard: from its first control, Tab goes on to mute and hang up; it folds as focus leaves", () => {
  vi.useFakeTimers();
  const host = page("card", { pointerInside: false });
  expect(document.querySelector("#call-controls")).toBeNull();
  fireEvent.keyDown(document, { key: "Tab" });
  const first = screen.getByRole("button", { name: /^Conversations/ });
  act(() => first.focus());
  const mute = document.querySelector<HTMLElement>("#call-controls #mute")!;
  // After what has the focus, in the page's order: Tab reaches it.
  expect(first.compareDocumentPosition(mute) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  act(() => mute.focus());
  fireEvent.click(mute, { detail: 0 });
  expect(host.run).toHaveBeenCalledWith({ command: "toggle-mute" });
  act(() => document.querySelector<HTMLElement>("#call-controls #connect")!.focus());
  expect(document.querySelector("#call-controls")).not.toBeNull();
  act(() => (document.activeElement as HTMLElement).blur());
  expect(document.querySelector("#call-controls")).toBeNull();
});

test("a press of the pointer on the title card holds nothing out: it folds as the pointer leaves", () => {
  vi.useFakeTimers();
  const host = page("card", { pointerInside: true });
  act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + CLICK_GUARD_MS + 10); });
  document.documentElement.dataset.input = "pointer";
  act(() => screen.getByRole("button", { name: "Hide captions" }).focus());
  host.point(false);
  act(() => { vi.advanceTimersByTime(HIDE_DELAY_MS + 10); });
  expect(document.querySelector("#call-controls")).toBeNull();
  delete document.documentElement.dataset.input;
});

test("just the avatar: its voice text is the lower third, docked under it in the screen's upper half, over it in the lower half", () => {
  vi.useFakeTimers();
  page("avatar");
  expect(document.querySelector(".floating-card")).toHaveAttribute("data-open", "down");
  // The stage's voice layer in its lower-third look (stage-voice.css paints it): two lines a page, the stage's type at its floor.
  const column = document.querySelector<HTMLElement>(".avatar-card > .avatar-voice.docked-voice")!;
  expect(column).toHaveClass("stage-voice");
  expect(column).toHaveAttribute("data-look", "lower-third");
  expect(column.style.getPropertyValue("--fsA")).toBe("18px");
  expect(column.style.getPropertyValue("--fsP")).toBe("16px");
  const card = column.querySelector(":scope > .vcap.agent")!;
  expect(card).not.toBeNull();
  expect(card.querySelector<HTMLElement>(".paged-text")!.style.getPropertyValue("--paged-lines")).toBe("2");
  expect(litPart(card as HTMLElement).played).toBe("Okay. I'll start with");
  // Its controls come out of a handle, shown by the pointer on the creature only.
  expect(document.querySelector(".avatar-dock")).toBeNull();
  cleanup();
  page("avatar", { place: { vertical: "lower", horizontal: "left" } });
  expect(document.querySelector(".floating-card")).toHaveAttribute("data-open", "up");
  expect(document.querySelector(".avatar-voice .vcap.agent")).not.toBeNull();
});

test("the title card: its captions are the stage's voice text, docked after it: the reply lit as it is heard, never plain lines", () => {
  vi.useFakeTimers();
  page("card");
  const column = document.querySelector(".floating-card > .docked-voice.card-voice")!;
  expect(column).not.toBeNull();
  expect(column.previousElementSibling).toHaveClass("title-card");
  const card = column.querySelector<HTMLElement>(":scope > .vcap.agent")!;
  expect(litPart(card).played).toBe("Okay. I'll start with");
  // The stage's reading: three lines a page, the words said in the ink and the rest quiet.
  expect(card.querySelector(".paged-text[data-turn=page] .lit-text")).not.toBeNull();
  expect(document.querySelector(".caption-line, .card-captions-lines")).toBeNull();
  // It is the card's own look, in the window's margin: the stage's own would be cut by the window's edge (card-shadow.test.ts).
  expect(card).toHaveAttribute("translate", "no");
});

test("with captions off, neither the title card nor the avatar docks any voice text; the stage's tile keeps the room's own switch", () => {
  localStorage.setItem("sidevoice.captions", "off");
  try {
    page("card");
    expect(document.querySelector(".docked-voice")).toBeNull();
    cleanup();
    page("avatar");
    expect(document.querySelector(".docked-voice")).toBeNull();
  } finally { localStorage.removeItem("sidevoice.captions"); }
});

test("nothing said, nothing docked: the column is empty (and out of the flow) between turns", () => {
  page("card", {}, { botLive: false, karaokeState: null, history: [] });
  const column = document.querySelector(".docked-voice")!;
  expect(column).toBeEmptyDOMElement();
  cleanup();
  page("avatar", {}, { botLive: false, karaokeState: null, history: [] });
  expect(document.querySelector(".avatar-voice")).toBeEmptyDOMElement();
});

/** The person's turn, as the room's facts say it at each step (stage-phone-balloon's states). */
const KEY = LOGIN;
const draft = { segment: "u", thread: KEY, role: "user", text: "", name: "", time: 5, session: "s1", seq: 5, draft: true };
const speaks = { botLive: false, karaokeState: null, userLive: true, userTurn: { id: "u", segment: "u", thread: KEY }, pendingPhase: "listening", history: [draft] };
const transcribes = { ...speaks, userLive: false, pendingPhase: "transcribing" };
const sends = { userLive: false, userTurn: null, pendingPhase: "", pendingText: "",
  history: [{ ...draft, segment: "u-sent", text: "Run the tests and tell me what fails.", draft: false, delivery: "delivered" }] };

test.each(["card", "avatar"])("%s: the person's turn is the stage's pill, then \"Transcribing\", then what was sent; the reply it cuts in on lifts away", (format) => {
  vi.useFakeTimers();
  const host = page(format);
  const column = () => document.querySelector(".docked-voice")!;
  const reply = () => column().querySelector(".vcap.agent")!;
  expect(reply()).not.toHaveAttribute("data-leaving");
  // They speak: the pill (their voice's lines) in the reply's place, which lifts away.
  host.say(speaks);
  const pill = column().querySelector(".vcap.person.pill")!;
  expect(pill).toHaveAttribute("data-phase", "listening");
  expect(pill.querySelector(".turn-mark")).not.toBeNull();
  expect(reply()).toHaveAttribute("data-leaving");
  // Lifted away, it is gone: faded in the column's one cell, it would keep the room of its three lines and its width, and the pill beside it
  // would be as tall as it (a circle) and as wide.
  act(() => { vi.advanceTimersByTime(SENT_LEAVING_MS); });
  expect(column().querySelector(".vcap.agent")).toBeNull();
  expect(column().children).toHaveLength(1);
  // Cancel sending: the card's command, from the pill's ×.
  fireEvent.click(screen.getByRole("button", { name: "Cancel sending" }));
  expect(host.run).toHaveBeenCalledWith({ command: "cancel-input" });
});

/* The microphone is the room's: the card has none, and draws the voice from the level the app relays with each state. */
test.each(["card", "avatar", "pip"])("%s: the pill's lines move with the microphone's level the app relays, and settle when it is silent", async (format) => {
  const host = page(format, {}, speaks);
  const drawn = () => [...document.querySelectorAll<HTMLElement>(".vcap.pill .turn-line > span:last-child")].map((line) => line.style.transform);
  await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
  const silent = drawn();
  expect(silent).toHaveLength(5);
  host.hear(70);
  await waitFor(() => drawn().forEach((line, i) => expect(line).not.toBe(silent[i])), { timeout: 4000 });
  host.hear(0);
  await waitFor(() => expect(drawn()).toEqual(silent), { timeout: 4000 });
});

/* The person's turn over a reply the voice holds for it (the voice's "held": no longer sounding, still the reply on the stage). When the turn closes
 * with words, the room withdraws the reply after the words are sent: the card must not come back for the seconds that reply lingers. It comes
 * back when the voice takes the reply up again (a turn that came to nothing), popping in. */
const REPLY_MESSAGE = (ROOM.history as unknown as Array<Record<string, unknown>>)[0];
const HELD = { botLive: false, karaokeState: { segment: "h-2", from: 20, to: 20 } };
const SENT = { ...draft, segment: "u-sent", text: "Run the tests and tell me what fails.", draft: false, delivery: "delivered" };
const speaksOver = { ...speaks, ...HELD, history: [REPLY_MESSAGE, draft] };
const closesEmpty = { userLive: false, userTurn: null, pendingPhase: "", pendingText: "", ...HELD, history: [REPLY_MESSAGE] };
const closesWithWords = { ...closesEmpty, history: [REPLY_MESSAGE, SENT] };
const withdrawn = { karaokeState: null, botLive: false, history: [{ ...REPLY_MESSAGE, audio: "unplayed" }, SENT] };

test.each(["card", "avatar"])("%s: a reply the person's turn cut in on stays gone after a turn with words, even when its withdrawal comes later", (format) => {
  vi.useFakeTimers();
  const host = page(format);
  const reply = () => document.querySelector(".docked-voice .vcap.agent");
  expect(reply()).not.toBeNull();
  host.say(speaksOver);
  expect(reply()).toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(SENT_LEAVING_MS); });
  expect(reply()).toBeNull();
  // The turn closes with words; the room has not withdrawn the reply yet (it does so after the message): it does not come back.
  host.say(closesWithWords);
  expect(reply()).toBeNull();
  // Its withdrawal lands: the reply lingers as a normal end, and its card does not show for it.
  host.say(withdrawn);
  expect(reply()).toBeNull();
  act(() => { vi.advanceTimersByTime(AGENT_LINGER_MS + SENT_LEAVING_MS); });
  expect(reply()).toBeNull();
});

test.each(["card", "avatar"])("%s: the withdrawal landing while the cut reply still lifts away does not bring it back", (format) => {
  vi.useFakeTimers();
  const host = page(format);
  const reply = () => document.querySelector(".docked-voice .vcap.agent");
  host.say(speaksOver);
  act(() => { vi.advanceTimersByTime(200); });
  host.say(closesWithWords);
  host.say(withdrawn);
  // Still lifting away, not shown again; gone when its time is up.
  expect(reply()).toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(SENT_LEAVING_MS - 200); });
  expect(reply()).toBeNull();
  act(() => { vi.advanceTimersByTime(AGENT_LINGER_MS + SENT_LEAVING_MS); });
  expect(reply()).toBeNull();
});

test.each(["card", "avatar"])("%s: a reply the person's turn cut in on comes back, popping in, when the voice takes it up again", (format) => {
  vi.useFakeTimers();
  const host = page(format);
  const reply = () => document.querySelector(".docked-voice .vcap.agent");
  host.say(speaksOver);
  act(() => { vi.advanceTimersByTime(SENT_LEAVING_MS); });
  expect(reply()).toBeNull();
  // The turn came to nothing: the voice still holds the reply, which stays away until it sounds.
  host.say(closesEmpty);
  expect(reply()).toBeNull();
  host.say({ botLive: true, karaokeState: { segment: "h-2", from: 20, to: 40 } });
  expect(reply()).not.toBeNull();
  expect(reply()).not.toHaveAttribute("data-leaving");
});

test("just the avatar: a press on its voice text moves nothing, a press on the creature drags", () => {
  vi.useFakeTimers();
  const host = page("avatar");
  const voice = document.querySelector(".avatar-voice")!;
  fireEvent.pointerDown(voice, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(voice, { pointerId: 1, screenX: 140, screenY: 110 });
  expect(host.drag).not.toHaveBeenCalled();
  fireEvent.pointerUp(voice, { pointerId: 1, screenX: 140, screenY: 110 });
  const figure = document.querySelector(".avatar-figure")!;
  fireEvent.pointerDown(figure, { button: 0, pointerId: 2, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(figure, { pointerId: 2, screenX: 140, screenY: 110 });
  expect(host.drag).toHaveBeenCalledWith("start");
});

test("the title card: a press on its voice text drags the card, as a press anywhere on it does", () => {
  vi.useFakeTimers();
  const host = page("card");
  const reply = document.querySelector(".docked-voice")!;
  fireEvent.pointerDown(reply, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(reply, { pointerId: 1, screenX: 140, screenY: 110 });
  expect(host.drag).toHaveBeenCalledWith("start");
});

test.each(["card", "avatar"])("%s: transcribing is the pill's bars, pulsing, without a word, and what was sent pops out of it as a card for 3s, then leaves", (format) => {
  vi.useFakeTimers();
  const host = page(format, {}, { botLive: false, karaokeState: null, history: [] });
  host.say(speaks);
  host.say(transcribes);
  const pill = document.querySelector(".docked-voice .vcap.person.pill")!;
  expect(pill).toHaveAttribute("data-phase", "transcribing");
  expect(pill.querySelector(".turn-mark")).toHaveAttribute("data-phase", "transcribing");
  // One announcer, a live region with the text; the bars are labelled and not live.
  expect(pill.querySelectorAll("[role=status]")).toHaveLength(1);
  expect(pill.querySelector("[role=status]")).toHaveTextContent("Transcribing what you said");
  expect(pill.querySelector(".turn-mark")).toHaveAttribute("role", "img");
  expect(pill.textContent).toBe("Transcribing what you said");
  host.say(sends);
  expect(document.querySelector(".docked-voice .vcap.pill")).toBeNull();
  const sent = document.querySelector<HTMLElement>(".docked-voice .vcap.person.sent")!;
  expect(sent).toHaveTextContent("Run the tests and tell me what fails.");
  act(() => { vi.advanceTimersByTime(PAGE_MS - 1); });
  expect(sent).not.toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(1); });
  expect(sent).toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(SENT_LEAVING_MS); });
  expect(document.querySelector(".docked-voice .vcap")).toBeNull();
  expect(document.querySelector(".docked-voice")).toBeEmptyDOMElement();
});

test("the facts relayed are plain data: the socket as whether there is one, nothing browsed, only the call's history and others' unseen replies", () => {
  const facts = cardFacts({ ...createRoomStore().getState().facts, ...ROOM, viewedThread: "fp-1|t-other", roomSeen: { "fp-1|t-other": 1 },
    history: [...ROOM.history!, { segment: "o-1", thread: "fp-1|t-other", role: "assistant", text: "seen", time: 2, session: "s1", seq: 1 },
      { segment: "o-2", thread: "fp-1|t-other", role: "assistant", text: "new", time: 3, session: "s1", seq: 2 }] } as SessionFacts);
  expect(facts.ws).toBe(true);
  expect(facts.viewedThread).toBeNull();
  expect(facts.history.map((record) => record.segment)).toEqual(["h-2", "o-2"]);
  expect(() => JSON.stringify(facts)).not.toThrow();
});

test("the picture may be resized freely: a resized window of any shape is laid out as it is", () => {
  const resize = vi.fn();
  page("pip", { size: { width: 700, height: 420 } }, {}, { resize });
  // Width and height both come from the window: not 16:9 of the width.
  const card = document.querySelector<HTMLElement>(".floating-card")!;
  expect(card.style.getPropertyValue("--card-w")).toBe(700 - 2 * CARD_MARGIN + "px");
  expect(card.style.getPropertyValue("--card-h")).toBe(420 - 2 * CARD_MARGIN + "px");
  expect(document.querySelector(".picture-card")).toHaveAttribute("data-sized");
});

test("the picture says the agent works as the call screen does: to assistive tech, with no badge over the creature", () => {
  page("pip", {}, { harness: { "fp-1|t-login": true }, history: [], karaokeState: null, botLive: false, workingSince: { "fp-1|t-login": 0 }, now: WORKING_SHOWN_AFTER_MS });
  expect(document.querySelector(".picture-card .call-stage .stage-tile")).toHaveAttribute("data-mood", "working");
  expect(document.querySelector(".picture-card .stage-tile [role=status]")).toHaveTextContent(translator("en")("stage.working"));
});

test("the picture's title is the call screen's, with no state line of its own; can't receive and reconnecting are shown under it, one at a time", () => {
  const host = page("pip", {}, { people: [{ ...(ROOM.people as object[])[0], harness: "claude-code", engine: { label: "Opus", effort: "high" }, reach: { state: "holding" } }], botLive: false, karaokeState: null, history: [] });
  expect(document.querySelector(".picture-card .stage-title h2 .stage-heading-name")).toHaveTextContent("Fix the slow login");
  expect(document.querySelector(".picture-card .stage-model")).toHaveTextContent("Opus · high");
  const lines = () => [...document.querySelectorAll(".picture-card .stage-title .stage-holding-line")].map((line) => line.textContent);
  expect(lines()).toEqual([translator("en")("state.holding")]);
  expect(document.querySelector(".picture-card .card-state")).toBeNull();
  // Its live region is there before it says anything, so it is read out as well as seen.
  const region = document.querySelector<HTMLElement>(".picture-card .card-reconnecting")!;
  expect(region).toHaveAttribute("role", "status");
  expect(region).toBeEmptyDOMElement();
  host.say({ reconnectShown: true });
  expect(lines()).toEqual([translator("en")("card.reconnecting")]);
  expect(region).toHaveTextContent(translator("en")("card.reconnecting"));
  expect(region.querySelector(".ui-dot")).not.toBeNull();
  expect(screen.getByText(translator("en")("card.reconnecting")).closest(".sr-only")).toBeNull();
  host.say({ reconnectShown: false });
  expect(lines()).toEqual([translator("en")("state.holding")]);
});

const expanded = () => document.querySelector(".floating-card")!.hasAttribute("data-expanded");

test("just the avatar: no handle, no compact card; its ring is there for Tab, over the head and under it", () => {
  page("avatar");
  expect(document.querySelector(".avatar-handle, .avatar-dock, .compact-card, .avatar-compact")).toBeNull();
  expect(expanded()).toBe(false);
  const ring = [...document.querySelectorAll(".avatar-controls > .avatar-control")].map((node) => node.getAttribute("data-control"));
  expect(ring).toEqual(["conversations", "openApp", "settings", "close", "mute", "captions", "skip", "hangup"]);
});

test("just the avatar: the pointer on the creature opens the card after 120ms, away it folds after 500ms; its voice text is not the creature", () => {
  vi.useFakeTimers();
  page("avatar");
  fireEvent.pointerOver(document.querySelector(".avatar-voice")!);
  act(() => { vi.advanceTimersByTime(700); });
  expect(expanded()).toBe(false);
  fireEvent.pointerOver(document.querySelector(".avatar-figure")!);
  act(() => { vi.advanceTimersByTime(110); });
  expect(expanded()).toBe(false);
  act(() => { vi.advanceTimersByTime(20); });
  expect(expanded()).toBe(true);
  // Away: it folds after the usual delay and, once faded, its box leaves the window's flow.
  fireEvent.pointerLeave(document.querySelector(".avatar-card")!);
  act(() => { vi.advanceTimersByTime(480); });
  expect(expanded()).toBe(true);
  act(() => { vi.advanceTimersByTime(40); });
  expect(expanded()).toBe(false);
  act(() => { vi.advanceTimersByTime(300); });
});

test("just the avatar: a control clicked with the pointer holds nothing; the keyboard's focus does, and Tab opens, Escape folds", () => {
  vi.useFakeTimers();
  page("avatar");
  fireEvent.pointerOver(document.querySelector(".avatar-figure")!);
  act(() => { vi.advanceTimersByTime(130); });
  const captions = document.querySelector<HTMLElement>(".avatar-controls [data-control=captions] button")!;
  act(() => { vi.advanceTimersByTime(CLICK_GUARD_MS + 10); });
  // Focus from the mouse is not :focus-visible.
  const matches = Element.prototype.matches;
  const visible = vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) { return selector === ":focus-visible" ? false : matches.call(this, selector); });
  act(() => captions.focus());
  fireEvent.pointerLeave(document.querySelector(".avatar-card")!);
  act(() => { vi.advanceTimersByTime(700); });
  expect(expanded()).toBe(false);
  visible.mockRestore();
  // Tab: focus-visible inside the folded card opens it at once.
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) { return selector === ":focus-visible" ? true : matches.call(this, selector); });
  act(() => document.querySelector<HTMLElement>(".avatar-controls [data-control=mute] button")!.focus());
  expect(expanded()).toBe(true);
  // It holds as long as that focus stays, whatever the pointer does.
  act(() => { vi.advanceTimersByTime(900); });
  expect(expanded()).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(expanded()).toBe(false);
  expect(document.activeElement).toBe(document.body);
  vi.restoreAllMocks();
});

test("just the avatar: dragging puts the card away at once and keeps its box until the drop; dropped on the creature it returns after 120ms", () => {
  vi.useFakeTimers();
  const host = page("avatar");
  const figure = document.querySelector(".avatar-figure")!;
  fireEvent.pointerOver(figure);
  act(() => { vi.advanceTimersByTime(130); });
  expect(expanded()).toBe(true);
  fireEvent.pointerDown(figure, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(figure, { pointerId: 1, screenX: 120, screenY: 110 });
  expect(host.drag).toHaveBeenCalledWith("start");
  expect(expanded()).toBe(false);
  expect(document.querySelector(".floating-card")).toHaveAttribute("data-dragging");
  // Nothing opens it mid-drag; its box stays in the flow.
  fireEvent.pointerOver(figure);
  act(() => { vi.advanceTimersByTime(700); });
  expect(expanded()).toBe(false);
  // Dropped on the creature (jsdom has no layout: the creature is what is under the point).
  document.elementFromPoint = vi.fn().mockReturnValue(figure);
  const under = vi.mocked(document.elementFromPoint);
  fireEvent.pointerUp(figure, { pointerId: 1, screenX: 120, screenY: 110 });
  expect(host.drag).toHaveBeenLastCalledWith("end");
  expect(document.querySelector(".floating-card")).not.toHaveAttribute("data-dragging");
  act(() => { vi.advanceTimersByTime(130); });
  expect(expanded()).toBe(true);
  // Dropped elsewhere: folded, the box out of the flow.
  fireEvent.pointerDown(figure, { button: 0, pointerId: 2, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(figure, { pointerId: 2, screenX: 140, screenY: 110 });
  under.mockReturnValue(document.body);
  fireEvent.pointerUp(figure, { pointerId: 2, screenX: 140, screenY: 110 });
  act(() => { vi.advanceTimersByTime(300); });
  expect(expanded()).toBe(false);
  vi.restoreAllMocks();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

test("just the avatar: with the controls always shown the card is out, and comes back on the drop", () => {
  vi.useFakeTimers();
  const host = page("avatar", { alwaysExpanded: true });
  expect(expanded()).toBe(true);
  const figure = document.querySelector(".avatar-figure")!;
  fireEvent.pointerDown(figure, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
  fireEvent.pointerMove(figure, { pointerId: 1, screenX: 120, screenY: 110 });
  expect(expanded()).toBe(false);
  fireEvent.pointerUp(figure, { pointerId: 1, screenX: 120, screenY: 110 });
  expect(host.drag).toHaveBeenLastCalledWith("end");
  expect(expanded()).toBe(true);
});

test("just the avatar: once open, the ring holds while the pointer is within 16px of the creature, and folds after leaving that", () => {
  vi.useFakeTimers();
  page("avatar");
  fireEvent.pointerOver(document.querySelector(".avatar-figure")!);
  act(() => { vi.advanceTimersByTime(130); });
  expect(expanded()).toBe(true);
  const rect = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom, width: right - left, height: bottom - top }) as DOMRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("avatar-figure") ? rect(180, 320, 0, 140) : rect(0, 0, 0, 0);
  });
  // Under the creature, within the hull's 16px of it: still on the card, so it holds.
  overAt(document.querySelector(".avatar-voice")!, 250, 150);
  act(() => { vi.advanceTimersByTime(700); });
  expect(expanded()).toBe(true);
  // Beyond it: it folds after the usual delay.
  overAt(document.querySelector(".avatar-voice")!, 250, 200);
  act(() => { vi.advanceTimersByTime(520); });
  expect(expanded()).toBe(false);
  vi.restoreAllMocks();
});

/** A pointerover at a point (jsdom has no PointerEvent, so the coordinates are put on the event). */
function overAt(node: Element, clientX: number, clientY: number) {
  const event = createEvent.pointerOver(node);
  Object.defineProperty(event, "clientX", { value: clientX });
  Object.defineProperty(event, "clientY", { value: clientY });
  fireEvent(node, event);
}

// ---------- an offline agent (R3): the creature's still grey face, and the state, in every format ----------

const OFFLINE = { botLive: false, karaokeState: null, history: [],
  people: [{ thread_id: "t-login", title: "Fix the slow login", available: false, node: "fp-1", reach: { state: "offline" } }] };

test("the picture: an offline agent is the call screen's WANTED poster; the title card's creature wears its offline look, and the line says it", () => {
  vi.useFakeTimers();
  page("pip", {}, OFFLINE);
  expect(document.querySelector(".picture-card .stage-tile .stage-wanted")).not.toBeNull();
  cleanup();
  page("card", {}, OFFLINE);
  expect(document.querySelector(".floating-card .sv-avatar")).toHaveAttribute("data-avatar-state", "offline");
  const line = document.querySelector(".floating-card .card-state")!;
  expect(line).toHaveAttribute("data-mood", "offline");
  expect(line).toHaveTextContent(translator("en")("state.offline"));
  expect(line.querySelector("svg")).not.toBeNull();
});

test("just the avatar: an offline agent is the stage's WANTED poster in the creature's place, said politely", () => {
  vi.useFakeTimers();
  page("avatar", {}, OFFLINE);
  expect(document.querySelector(".avatar-card")).toHaveAttribute("data-wanted");
  expect(document.querySelector(".avatar-figure .avatar-wanted[role=img] canvas")).not.toBeNull();
  expect(document.querySelector(".avatar-figure .sv-avatar")).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent(translator("en")("state.offline"));
});

// ---------- the avatar's column: its voice text centred on the creature (R13), the creature where it rests ----------

/** The card's layout in jsdom has no boxes: the creature and the voice text get the widths the test says. */
function boxes(figure: number, voice: number, compact = 300) {
  const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get");
  width.mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("avatar-figure") ? figure : this.classList.contains("avatar-voice") ? voice : this.classList.contains("avatar-compact") ? compact : 0;
  });
  return width;
}
const column = () => {
  const card = document.querySelector<HTMLElement>(".avatar-card")!;
  return { figure: card.style.getPropertyValue("--figure-x"), voice: card.style.getPropertyValue("--voice-x"), compact: card.style.getPropertyValue("--compact-x") };
};

test.each([["person's pill", speaks], ["agent's balloon", {}]] as const)("just the avatar: the %s is centred on the creature, wider than it and with room all round", (_name, facts) => {
  vi.useFakeTimers();
  const width = boxes(160, 300);
  try {
    page("avatar", { room: { left: 500, right: 500 } }, facts);
    expect(column()).toEqual({ figure: "70px", voice: "0px", compact: "" });
    expect(document.querySelector(".avatar-voice .vcap")).not.toBeNull();
  } finally { width.mockRestore(); }
});

test("just the avatar: near an edge the creature keeps its place and the voice text slides in by what is missing; a host that cannot say centres it", () => {
  vi.useFakeTimers();
  const width = boxes(160, 300);
  try {
    // Centred it would reach 70px past the creature on each side; only 20px of room on the left: the window reaches 20 there.
    page("avatar", { room: { left: 20, right: 400 } });
    expect(column()).toMatchObject({ figure: "20px", voice: "0px" });
    cleanup();
    // Against the right edge: nothing past the creature on the right (the app would move the window in, and the creature with it).
    page("avatar", { room: { left: 400, right: 0 } });
    expect(column()).toMatchObject({ figure: "140px", voice: "0px" });
    cleanup();
    page("avatar");
    expect(column()).toMatchObject({ figure: "70px", voice: "0px" });
  } finally { width.mockRestore(); }
});

test("just the avatar: the person's pill stays centred under the creature at the left edge, the right edge and the middle; only the wider box slides", () => {
  // The column is as wide as what it holds (call-card.css: max-content; only the lower third's box takes the column's width): the pill
  // alone is 120px, the agent's box 300px. The pill fits under a 160px creature anywhere: centred, 20px in. The box does not fit past an
  // edge with no room there: it slides by what is missing, and the creature keeps its place (operator, 2026-12-04, decided: as production).
  vi.useFakeTimers();
  const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get");
  width.mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("avatar-figure")) return 160;
    if (!this.classList.contains("avatar-voice")) return 0;
    return this.querySelector(".vcap.agent, .vcap.sent") ? 300 : this.querySelector(".vcap.pill") ? 120 : 0;
  });
  try {
    for (const room of [{ left: 0, right: 600 }, { left: 600, right: 0 }, { left: 600, right: 600 }]) {
      page("avatar", { room }, speaks);
      expect(document.querySelector(".avatar-voice > .vcap.pill"), JSON.stringify(room)).not.toBeNull();
      // The pill's middle on the creature's middle: 20 + 60 = 0 + 80.
      expect(column(), JSON.stringify(room)).toMatchObject({ figure: "0px", voice: "20px" });
      cleanup();
    }
    // The agent's box: centred with room all round; against an edge, flush with it on that side, the creature where it rests.
    page("avatar", { room: { left: 600, right: 600 } });
    expect(column()).toMatchObject({ figure: "70px", voice: "0px" });
    cleanup();
    page("avatar", { room: { left: 600, right: 0 } });
    expect(column()).toMatchObject({ figure: "140px", voice: "0px" });
    cleanup();
    page("avatar", { room: { left: 0, right: 600 } });
    expect(column()).toMatchObject({ figure: "0px", voice: "0px" });
  } finally { width.mockRestore(); }
});

test("just the avatar: where the creature and its room are narrower than the text, the text is capped to that width and placed after the cap", () => {
  vi.useFakeTimers();
  // The boxes report the text's width as the cap leaves it: 300px wide, wrapped to what the card set.
  const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get");
  width.mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("avatar-figure")) return 160;
    if (!this.classList.contains("avatar-voice")) return 0;
    const cap = parseFloat(this.closest<HTMLElement>(".avatar-card")!.style.getPropertyValue("--voice-max"));
    return Number.isNaN(cap) ? 300 : Math.min(300, cap);
  });
  try {
    // 20px a side: 200px to be in, so the 300px text wraps to 200 and is centred (nothing left to slide).
    page("avatar", { room: { left: 20, right: 20 } });
    const card = document.querySelector<HTMLElement>(".avatar-card")!;
    expect(card.style.getPropertyValue("--voice-max")).toBe("200px");
    expect(column()).toMatchObject({ figure: "20px", voice: "0px" });
    cleanup();
    // A host that cannot say: no cap.
    page("avatar");
    expect(document.querySelector<HTMLElement>(".avatar-card")!.style.getPropertyValue("--voice-max")).toBe("");
  } finally { width.mockRestore(); }
});
