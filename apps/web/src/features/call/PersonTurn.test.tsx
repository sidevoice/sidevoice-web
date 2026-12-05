import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, render } from "@testing-library/react";
import type { ChatMessage, ConversationView } from "../../state/room-types";
import { VARIANTS_KEY } from "../../lib/variants";
import { PersonTurn } from "./PersonTurn";
import { PAGE_MS } from "./PagedText";
import { SENT_LEAVING_MS } from "./speech-reading";

const LONG = "Okay, so here's what I'd like you to do next. First, go through the settings pane and check that every toggle "
  + "still saves when you change it. Then look at the transcript on a phone. And when you're done, push it on a branch.";
const SHORT = "Push it.";

const said = (segment: string, text: string): ChatMessage =>
  ({ id: segment, segment, role: "user", text, name: "You", time: 1 } as unknown as ChatMessage);
const listening = (messages: ChatMessage[] = []): ConversationView =>
  ({ messages, pendingText: "", pendingCancellable: true, pendingPhase: "listening" });
const settled = (messages: ChatMessage[]): ConversationView => ({ messages, pendingText: "", pendingCancellable: false, pendingPhase: "" });

/* The person's turn on the stage (the design reference's T36 without streamed words, T27): the icon pill where the words will
 * come, "Transcribing" in it while it is, the × to take the turn back on it; then what was sent pops out of it, a card cut to its
 * lines, for PAGE_MS, and lifts away. */
function cardTurn(text = LONG, view: ConversationView = listening()) {
  const shown = render(<PersonTurn conversation={view} />);
  const to = (conversation: ConversationView, cut = false) => shown.rerender(<PersonTurn conversation={conversation} cut={cut} />);
  return { to, sent: () => to(settled([said("u-1", text)])), unmount: shown.unmount, container: shown.container };
}
/** The person's turn taken from speaking to sent. */
function turn(text = LONG) {
  const shown = cardTurn(text);
  shown.sent();
  return { ...shown, first: [said("u-1", text)] };
}
const pill = () => document.querySelector<HTMLElement>(".vcap.card.person.pill");
const sentCard = () => document.querySelector<HTMLElement>(".vcap.card.person.sent");
const sentCards = () => [...document.querySelectorAll<HTMLElement>(".vcap.card.person.sent")];
/** The sent card showing `text`. */
const saying = (text: string) => sentCards().find((card) => card.querySelector(".vcap-said")!.textContent === text) ?? null;
const words = () => document.querySelector<HTMLElement>(".vcap-said")!;
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

/** It stays `shown` — not a moment less, not a moment more — then leaves, and is gone SENT_LEAVING_MS later. */
function staysThenGoes(shown: number, card: () => HTMLElement | null = sentCard) {
  tick(shown - 1);
  expect(card()).not.toBeNull();
  expect(card()).not.toHaveAttribute("data-leaving");
  tick(1);
  expect(card()).toHaveAttribute("data-leaving");
  tick(SENT_LEAVING_MS - 1);
  expect(card()).not.toBeNull();
  tick(1);
  expect(card()).toBeNull();
}

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { localStorage.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

test("what was sent shows its words in one clamped box: no paging, no drawing, cut or smaller type", () => {
  turn();
  expect(words().textContent).toBe(LONG);
  expect(sentCard()!.querySelector(".paged-text, .paged-text-run")).toBeNull();
  for (const decided of ["data-lines", "data-small", "data-faded", "data-more"]) expect(words()).not.toHaveAttribute(decided);
  // No delivery known: nothing drawn on it but its words.
  expect(sentCard()!.querySelector("svg")).toBeNull();
});

test("a choice the preview's panel stored for sent-text or sent-repeat changes nothing", () => {
  for (const stored of [{ "sent-text": "tail" }, { "sent-text": "clamp" }, { "sent-text": "shrink" }, { "sent-text": "line" },
    { "sent-repeat": "replace" }, { "sent-repeat": "stack" }]) {
    localStorage.setItem(VARIANTS_KEY, JSON.stringify(stored));
    const { to, first, unmount } = turn();
    expect(words().textContent).toBe(LONG);
    expect(words()).not.toHaveAttribute("data-lines");
    // Speaking again, it lifts away at once, the pill back in.
    to(listening(first));
    expect(sentCard()).toHaveAttribute("data-leaving");
    expect(pill()).not.toBeNull();
    unmount();
  }
});

/* How long it stays: PAGE_MS, whatever its length; no paging. */

test("a short sent turn stays a page's time, then lifts away and is gone", () => {
  const { container } = turn(SHORT);
  staysThenGoes(PAGE_MS);
  expect(container).toBeEmptyDOMElement();
});

test("a long one stays PAGE_MS too, whatever its length, and never turns a page", () => {
  turn();
  tick(PAGE_MS - 1);
  expect(words().textContent).toBe(LONG);
  expect(sentCard()!.querySelector(".paged-text-run")).toBeNull();
  staysThenGoes(1);
});

test("every clock stops with the turn: nothing left running once it is gone, nor once the stage is", () => {
  // The clocks the turn sets (window.setTimeout), neither run nor cleared yet; the renderer's own are not among them.
  const running = new Set<unknown>();
  const set = window.setTimeout, clear = window.clearTimeout;
  vi.spyOn(window, "setTimeout").mockImplementation(((go: () => void, ms?: number) => {
    const id = set(() => { running.delete(id); go(); }, ms);
    running.add(id);
    return id;
  }) as typeof window.setTimeout);
  vi.spyOn(window, "clearTimeout").mockImplementation((id) => { running.delete(id); clear(id); });
  const shown = turn();
  expect(running.size).toBe(1); // its time
  shown.unmount();
  expect(running.size).toBe(0);
  turn();
  tick(PAGE_MS);
  tick(SENT_LEAVING_MS);
  expect(sentCard()).toBeNull();
  expect(running.size).toBe(0);
});

/* Speaking again during its moment: it lifts away at once as the pill comes back in. */

test("speaking again, the sent turn lifts away at once as the pill comes in, and is gone when it has", () => {
  const { to, first, container } = turn();
  tick(300);
  to(listening(first));
  expect(sentCard()).toHaveAttribute("data-leaving");
  expect(pill()).not.toBeNull();
  expect(pill()).not.toHaveAttribute("data-leaving");
  tick(SENT_LEAVING_MS - 1);
  expect(sentCard()).not.toBeNull();
  tick(1);
  expect(sentCard()).toBeNull();
  expect(pill()).not.toBeNull();
  // The new turn cancelled: the one before does not come back.
  to(settled(first));
  expect(container).toBeEmptyDOMElement();
  tick(3 * PAGE_MS);
  expect(container).toBeEmptyDOMElement();
});

test("cut late in its time, it lifts away at once all the same", () => {
  const { to, first } = turn();
  tick(PAGE_MS - 100);
  to(listening(first));
  expect(sentCard()).toHaveAttribute("data-leaving");
  tick(SENT_LEAVING_MS);
  expect(sentCard()).toBeNull();
});

test("the next one sent shows alone, from the start of its own moment, on its own clock", () => {
  const { to, first, container } = turn();
  tick(PAGE_MS - 200);
  to(listening(first));
  tick(SENT_LEAVING_MS);
  expect(sentCard()).toBeNull();
  to(settled([...first, said("u-2", SHORT)]));
  expect(sentCards()).toHaveLength(1);
  expect(saying(SHORT)).not.toBeNull();
  expect(saying(SHORT)).not.toHaveAttribute("data-leaving");
  staysThenGoes(PAGE_MS, () => saying(SHORT));
  // The first one's time would have run until now and past: it never comes back.
  tick(3 * PAGE_MS);
  expect(container).toBeEmptyDOMElement();
});

test("sent while the one before still leaves: the new one shows at once on its own clock, the other goes on leaving", () => {
  const { to, first } = turn();
  to(listening(first));
  tick(200);
  to(settled([...first, said("u-2", SHORT)]));
  expect(saying(LONG)).toHaveAttribute("data-leaving");
  expect(saying(SHORT)).not.toHaveAttribute("data-leaving");
  tick(SENT_LEAVING_MS - 200);
  expect(saying(LONG)).toBeNull();
  staysThenGoes(PAGE_MS - (SENT_LEAVING_MS - 200), () => saying(SHORT));
});

/* The pill. */

test("while they speak, the icon pill (the microphone, the voice's bars) and the × to take it back", () => {
  cardTurn();
  expect(pill()).toHaveAttribute("data-phase", "listening");
  expect(pill()!.querySelector("svg")).not.toBeNull();
  expect(pill()!.querySelector(".turn-bars")).not.toBeNull();
  // The microphone: five bars of the voice mark are transcribing's, not listening's.
  expect(pill()!.querySelector('.turn-pill-lead [data-shown] > svg[data-icon-key="turnMic"]')).not.toBeNull();
  expect(pill()).not.toHaveTextContent(LONG.slice(0, 10));
  const cancel = pill()!.querySelector("button.turn-cancel")!;
  expect(cancel).toHaveAccessibleName("Cancel sending");
  // No tail on the person's turn: only the agent's reply card has one.
  expect(document.querySelector(".balloon-tail")).toBeNull();
});

test("transcribing keeps the pill's bars, pulsing and wordless, announced once, the × still on it", () => {
  const { to } = cardTurn();
  to(listening());
  const bars = pill()!.querySelector(".turn-bars")!;
  // The announcer is there, empty, while they speak: it is the same node whose text then changes (a live region announces that).
  const before = pill()!.querySelector("[role=status]")!;
  expect(before).toHaveTextContent("");
  to({ ...listening(), pendingPhase: "transcribing" });
  expect(pill()!.querySelector("[role=status]")).toBe(before);
  expect(pill()).toHaveAttribute("data-phase", "transcribing");
  // The same waveform, not a new one: it keeps the turn's last frame.
  expect(pill()!.querySelector(".turn-bars")).toBe(bars);
  expect(bars).toHaveAttribute("data-phase", "transcribing");
  expect(pill()!.querySelector(".tlabel, .ell")).toBeNull();
  // No visible word: the only text is the announcer's, hidden, and it is the one live region (the bars are labelled, not live).
  const announcer = pill()!.querySelector("[role=status]")!;
  expect(pill()!.querySelectorAll("[role=status]")).toHaveLength(1);
  expect(announcer).toHaveAttribute("data-turn-announcer");
  expect(announcer).toHaveTextContent("Transcribing what you said");
  expect(pill()!.textContent).toBe(announcer.textContent);
  expect(bars).toHaveAttribute("role", "img");
  expect(bars).toHaveAccessibleName("Transcribing what you said");
  // The microphone has turned into the transcript's lines, in the same place (one glyph, two faces).
  expect(pill()!.querySelector(".turn-pill-lead [data-shown] > svg")).toHaveAttribute("data-icon-key", "transcriptLines");
  expect(pill()!.querySelector('.turn-pill-lead svg[data-icon-key="turnMic"]')!.closest("[data-face]")).toHaveAttribute("aria-hidden", "true");
  expect(pill()!.querySelector("button.turn-cancel")).toHaveAccessibleName("Cancel sending");
});

test("the × takes the turn back (the room's cancel) and the pill lifts away, gone SENT_LEAVING_MS later", () => {
  const cancelInput = vi.fn(async () => {});
  (window as unknown as { sidevoiceActions: unknown }).sidevoiceActions = { cancelInput };
  const { to } = cardTurn();
  act(() => { pill()!.querySelector<HTMLButtonElement>("button.turn-cancel")!.click(); });
  expect(cancelInput).toHaveBeenCalledOnce();
  expect(pill()).toHaveAttribute("data-leaving");
  // The room drops the turn meanwhile: the pill keeps lifting away for its time.
  to(settled([]));
  tick(SENT_LEAVING_MS - 1);
  expect(pill()).toHaveAttribute("data-leaving");
  tick(1);
  expect(pill()).toBeNull();
  delete (window as unknown as { sidevoiceActions?: unknown }).sidevoiceActions;
});

/* What was sent. */

test("what was sent pops out where the pill was, cut to three lines, PAGE_MS, then lifts away and is gone", () => {
  const { sent } = cardTurn();
  sent();
  expect(pill()).toBeNull();
  expect(sentCard()).toHaveTextContent(LONG);
  expect(sentCard()!.querySelector(".vcap-said > span")).not.toBeNull();
  // No delivery known yet: no mark.
  expect(sentCard()!.querySelector(".vcap-receipt")).toBeNull();
  staysThenGoes(PAGE_MS, sentCard);
});

test("speaking again, or the agent's reply taking the place under the creature, sends what was sent away at once", () => {
  const first = cardTurn();
  first.sent();
  first.to(listening([said("u-1", LONG)]));
  expect(sentCard()).toHaveAttribute("data-leaving");
  expect(pill()).not.toBeNull();
  first.unmount();
  const second = cardTurn();
  second.sent();
  expect(sentCard()).not.toHaveAttribute("data-leaving");
  second.to(settled([said("u-1", LONG)]), true);
  expect(sentCard()).toHaveAttribute("data-leaving");
});

const withDelivery = (delivery?: string): ChatMessage => ({ ...said("u-1", LONG), delivery } as unknown as ChatMessage);

test.each(["delivered", "read", "not_sent"])("a %s message wears the transcript's delivery mark (operator, 2026-11-05)", (state) => {
  const { to } = cardTurn();
  to(settled([withDelivery(state)]));
  const mark = sentCard()!.querySelector<HTMLElement>(".vcap-receipt");
  expect(mark).not.toBeNull();
  expect(mark).toHaveAttribute("data-state", state);
  expect(mark!.getAttribute("aria-label")).toBeTruthy();
});
