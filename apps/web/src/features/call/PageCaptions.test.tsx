import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { RoomStoreContext, createRoomStore } from "../../state/room-store";
import type { SessionFacts } from "../../state/room-session-state.js";
import { CAPTIONS_OPTIONS_KEY, setCaptionsOptions } from "../../state/captions";
import { StageFrame, type FrameAsk } from "../avatar/creature/stage-frame";
import { DockedVoice, StageTile } from "./CallStage";
import { CallLayoutContext, NARROW_QUERY, createCallLayoutStore } from "../../state/call-layout";

/* The room's stage wears the lower third (decided 2026-12-03): the layer says so, the reply pages two lines, nobody is named, what the
 * person sent is theirs by its own class (stage-voice.css paints it lila), and the creature's framing never hears of captions. The
 * desktop card's picture of the stage and its docked cards keep today's cards. Whose words show and their size are the person's
 * (state/captions.ts). */

vi.mock("../../services/room-session-controller.js", () => ({}));

const REPLY = "Okay. I'll start with the login and then look at the cart tests. I'll tell you as soon as I have something.";
const THREAD = "fp-1|t-login";
const facts = (extra: Partial<SessionFacts> = {}): Partial<SessionFacts> => ({
  machinesReady: true, callNode: "fp-1", ws: {}, sessionId: "s1", roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
  people: [{ thread_id: "t-login", title: "Fix the slow login", available: true, reach: { state: "listening" }, node: "fp-1", machine: { host: "Laptop", id: "m1" }, harness: "claude" }],
  history: [{ segment: "h-2", thread: THREAD, role: "assistant", text: REPLY, name: "Fix the slow login", time: 1, session: "s1", audio: "playing" }],
  botLive: true, karaokeState: { segment: "h-2", from: 20, to: 20 },
  ...extra,
} as Partial<SessionFacts>);
/** The person's turn open (their pill), the agent quiet. */
const LISTENING = { botLive: false, karaokeState: null, userLive: true, userTurn: { id: "u1", segment: "u1", thread: THREAD }, pendingPhase: "listening" } as Partial<SessionFacts>;
const SENT = { segment: "u1", thread: THREAD, role: "user", text: "Look at the login first.", name: "", time: 2, session: "s1", delivery: "read" };

beforeEach(() => { localStorage.clear(); });
afterEach(() => { localStorage.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

function stage(extra: Partial<SessionFacts> = {}, piece: ReactNode = <StageTile />) {
  const store = createRoomStore();
  act(() => store.patch(facts(extra)));
  render(<RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={createCallLayoutStore(null)}>{piece}</CallLayoutContext.Provider></RoomStoreContext.Provider>);
  return store;
}
const layer = () => document.querySelector(".stage-tile .stage-voice")!;
const reply = () => document.querySelector(".stage-voice .vcap.agent:not(.meas)");
const pages = () => reply()!.querySelector(".paged-text")!;
const pill = () => document.querySelector(".stage-voice .vcap.pill:not(.meas)");
/** A tile `w` × `h` (jsdom lays nothing out): a desktop's 900 × 600 by default. */
function desktopTile(w = 900, h = 600) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) { return this.classList.contains("stage-tile") ? w : 0; });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) { return this.classList.contains("stage-tile") ? h : 0; });
}
/** Every framing the stage asks for, from now on. */
function framingsAsked(): FrameAsk[] {
  const asked: FrameAsk[] = [];
  const ask = StageFrame.prototype.ask;
  vi.spyOn(StageFrame.prototype, "ask").mockImplementation(function (this: StageFrame, next: FrameAsk) { asked.push(next); return ask.call(this, next); });
  return asked;
}
/** The page laid out for a phone (the layout's narrow rule). */
function phoneLayout() {
  vi.spyOn(window, "matchMedia").mockImplementation((media: string) => ({
    media, matches: media === NARROW_QUERY, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList);
}

test("the room's stage says the lower third on its layer and pages two lines; nobody is named, no tail points at the creature", () => {
  stage();
  expect(layer()).toHaveAttribute("data-look", "lower-third");
  expect(pages()).toHaveAttribute("data-turn", "page");
  expect(pages()).toHaveStyle({ "--paged-lines": "2" });
  expect(document.querySelector(".stage-voice .vcap-speaker")).toBeNull();
  expect(reply()!.querySelector(".balloon-tail")).toBeNull();
});

test("the person's pill names nobody, and what they sent is their own card, cut at two lines, no tail", () => {
  vi.useFakeTimers();
  const store = stage(LISTENING);
  expect(pill()).not.toBeNull();
  expect(pill()!.textContent).toBe("");
  expect(pill()!.querySelector(".vcap-speaker")).toBeNull();
  act(() => store.patch({ userLive: false, userTurn: null, pendingPhase: "", history: [...(facts().history as object[]), SENT] } as Partial<SessionFacts>));
  const card = document.querySelector<HTMLElement>(".stage-voice .vcap.person.sent:not(.meas)")!;
  expect(card).not.toBeNull();
  expect(card).toHaveTextContent("Look at the login first.");
  expect(card.style.getPropertyValue("--vcap-lines")).toBe("2");
  expect(card.querySelector(".balloon-tail, .vcap-speaker")).toBeNull();
});

test("the creature's framing never hears of captions: framed as at rest whoever speaks, nothing measured for it, nothing held", () => {
  desktopTile();
  const asked = framingsAsked();
  const store = stage(LISTENING);
  expect(document.querySelectorAll(".stage-voice > .meas")).toHaveLength(0);
  act(() => store.patch({ userLive: false, userTurn: null, pendingPhase: "", history: [...(facts().history as object[]), SENT] } as Partial<SessionFacts>));
  act(() => store.patch({ botLive: true, karaokeState: { segment: "h-2", from: 40, to: 40 } } as Partial<SessionFacts>));
  act(() => store.patch({ botLive: false, karaokeState: null } as Partial<SessionFacts>));
  expect(asked.length).toBeGreaterThan(0);
  for (const each of asked) {
    expect(each.rest).toBe(true);
    expect(each.cards).toBeNull();
    expect(each.opener).toBeNull();
  }
  expect(layer()).not.toHaveAttribute("data-hold");
});

test("on a phone, its one framing, with no card under the creature (a phone is framed for a turn, so it is asked with none), whoever speaks", () => {
  phoneLayout();
  desktopTile(390, 700);
  const asked = framingsAsked();
  const store = stage(LISTENING);
  expect(layer()).toHaveAttribute("data-phone");
  act(() => store.patch({ userLive: false, userTurn: null, pendingPhase: "", botLive: true, karaokeState: { segment: "h-2", from: 40, to: 40 } } as Partial<SessionFacts>));
  const phones = asked.filter((each) => each.phone);
  expect(phones.length).toBeGreaterThan(0);
  for (const each of phones) {
    expect(each.cards).toEqual({ below: 0, above: 0, xa: 0, xb: 390 });
    expect(each.opener).toBeNull();
  }
});

test("the desktop card's picture of the stage still asks room for its measured cards during a turn", () => {
  desktopTile();
  const asked = framingsAsked();
  stage(LISTENING, <StageTile card />);
  // (jsdom lays nothing out: the measured cards are 0 tall, but they are measured and asked for, the turn's opener said)
  expect(asked.some((each) => !each.rest && each.cards !== null && each.opener === "listening")).toBe(true);
});

test("the desktop card's picture of the stage keeps today's cards at the tile's own size: three lines, the tail, measured for the framing", () => {
  setCaptionsOptions({ size: "l" });
  stage({}, <StageTile card />);
  expect(layer()).not.toHaveAttribute("data-look");
  expect(pages()).toHaveStyle({ "--paged-lines": "3" });
  expect(reply()!.querySelector('.balloon-tail[data-tail="card"]')).not.toBeNull();
  expect(document.querySelectorAll(".stage-voice > .meas")).toHaveLength(3);
});

test("the desktop card's docked cards keep today's: three lines, no tail (no creature over them)", () => {
  stage({}, <div className="docked-voice"><DockedVoice /></div>);
  const card = document.querySelector(".docked-voice .vcap.agent")!;
  expect(card).not.toBeNull();
  expect(card.querySelector(".paged-text")).toHaveStyle({ "--paged-lines": "3" });
  expect(card.querySelector(".balloon-tail")).toBeNull();
});

test("whose words: only the agent's leaves the person's pill out, only theirs leaves the reply out, both shows both", () => {
  setCaptionsOptions({ who: "agent" });
  const store = stage();
  expect(reply()).not.toBeNull();
  act(() => store.patch(LISTENING));
  expect(pill()).toBeNull();
  // Their turn is still said to a screen reader as it is transcribed: the announcer stays, with nothing drawn.
  act(() => store.patch({ userLive: false, pendingPhase: "transcribing" } as Partial<SessionFacts>));
  expect(pill()).toBeNull();
  expect(document.querySelector(".stage-voice [data-turn-announcer]")).toHaveTextContent("Transcribing");
  act(() => store.patch({ userLive: true, pendingPhase: "listening" } as Partial<SessionFacts>));
  act(() => setCaptionsOptions({ who: "me" }));
  expect(pill()).not.toBeNull();
  act(() => store.patch({ userLive: false, userTurn: null, pendingPhase: "", botLive: true, karaokeState: { segment: "h-2", from: 20, to: 20 } } as Partial<SessionFacts>));
  expect(reply()).toBeNull();
  act(() => setCaptionsOptions({ who: "both" }));
  expect(reply()).not.toBeNull();
  // Both is today's: nothing kept.
  expect(localStorage.getItem(CAPTIONS_OPTIONS_KEY)).toBeNull();
});

test("the size scales the stage's caption type, lines on whole pixels", () => {
  // A desktop tile 900 × 600: the stage's type is 25.6px on 35px lines for the agent, 22.4px on 32px for the person.
  desktopTile();
  setCaptionsOptions({ size: "l" });
  stage();
  const style = (layer() as HTMLElement).style;
  expect(parseFloat(style.getPropertyValue("--fsA"))).toBeCloseTo(25.6 * 1.2, 5);
  expect(style.getPropertyValue("--lhA")).toBe("42px");
  expect(style.getPropertyValue("--lhP")).toBe("38px");
  act(() => setCaptionsOptions({ size: "s" }));
  expect(parseFloat(style.getPropertyValue("--fsA"))).toBeCloseTo(25.6 * 0.85, 5);
  expect(style.getPropertyValue("--lhA")).toBe("30px");
  act(() => setCaptionsOptions({ size: "m" }));
  expect(style.getPropertyValue("--lhA")).toBe("35px");
});
