import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { RoomStoreContext, createRoomStore } from "../../state/room-store";
import type { SessionFacts } from "../../state/room-session-state.js";
import { CAPTIONS_OPTIONS_KEY, setCaptionsOptions } from "../../state/captions";
import { CaptionsLookScope, type CaptionsLook } from "../../lib/captions-look";
import { DockedVoice, StageTile } from "./CallStage";

/* The captions' looks (lib/captions-look.ts, an open decision) on the stage: the layer says which, the reply's window holds as many
 * lines as the look pages, the lower third names who speaks, and whose words show is the person's (state/captions.ts). The
 * desktop card's docked cards keep today's whatever the look. */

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

beforeEach(() => { localStorage.clear(); });
afterEach(() => { localStorage.clear(); vi.useRealTimers(); });

function stage(look: CaptionsLook, extra: Partial<SessionFacts> = {}, piece: ReactNode = <StageTile />) {
  const store = createRoomStore();
  act(() => store.patch(facts(extra)));
  render(<RoomStoreContext.Provider value={store}><CaptionsLookScope look={look}>{piece}</CaptionsLookScope></RoomStoreContext.Provider>);
  return store;
}
const layer = () => document.querySelector(".stage-tile .stage-voice")!;
const reply = () => document.querySelector(".stage-voice .vcap.agent:not(.meas)");
const pages = () => reply()!.querySelector(".paged-text")!;
const pill = () => document.querySelector(".stage-voice .vcap.pill:not(.meas)");

test("today's look says nothing on the layer and pages three lines; an option says its name, and pages as it says", () => {
  stage("current");
  expect(layer()).not.toHaveAttribute("data-look");
  expect(pages()).toHaveAttribute("data-turn", "page");
  expect(pages()).toHaveStyle({ "--paged-lines": "3" });
  expect(reply()!.querySelector(".vcap-speaker")).toBeNull();
});

test.each([
  ["lower-third", 2, "page", true],
  ["split", 3, "page", false],
  ["karaoke", 2, "trail", false],
  ["minimal", 2, "page", false],
  ["bubble", 3, "page", false],
] as const)("%s: the layer says it, the reply pages %i lines (%s), the speaker named only in the lower third", (look, lines, turn, named) => {
  stage(look);
  expect(layer()).toHaveAttribute("data-look", look);
  expect(pages()).toHaveAttribute("data-turn", turn);
  expect(pages()).toHaveStyle({ "--paged-lines": String(lines) });
  const speaker = reply()!.querySelector(".vcap-speaker");
  if (named) {
    // The conversation's name over its words, unread (the transcript says who said what).
    expect(speaker).toHaveTextContent("Fix the slow login");
    expect(speaker).toHaveAttribute("aria-hidden", "true");
  } else expect(speaker).toBeNull();
});

test("the cards measured for the framing are today's in every look: the creature makes the same room whatever the option", () => {
  const measured = () => [...document.querySelectorAll(".stage-voice > .meas")].map((card) => card.outerHTML);
  stage("current");
  const today = measured();
  expect(today).toHaveLength(3);
  for (const look of ["lower-third", "split", "karaoke", "minimal", "bubble"] as const) {
    cleanup();
    stage(look);
    expect(measured()).toEqual(today);
  }
});

test("the desktop card's picture of the stage keeps today's look at the tile's own size, whatever the page says", () => {
  setCaptionsOptions({ size: "l" });
  stage("lower-third", {}, <StageTile card />);
  expect(layer()).not.toHaveAttribute("data-look");
  expect(pages()).toHaveStyle({ "--paged-lines": "3" });
  expect(reply()!.querySelector(".vcap-speaker")).toBeNull();
});

test("the lower third names the person too, \"You\", on their pill and on what they sent; no other look does", () => {
  stage("lower-third", LISTENING);
  expect(pill()!.querySelector(".vcap-speaker")).toHaveTextContent("You");
  cleanup();
  stage("karaoke", LISTENING);
  expect(pill()).not.toBeNull();
  expect(pill()!.querySelector(".vcap-speaker")).toBeNull();
});

test("the balloons look gives what the person sent a tail of its own, out toward them; no other look does", () => {
  vi.useFakeTimers();
  const store = stage("bubble", LISTENING);
  const sent = { segment: "u1", thread: THREAD, role: "user", text: "Look at the login first.", name: "", time: 2, session: "s1" };
  act(() => store.patch({ userLive: false, userTurn: null, pendingPhase: "", history: [...(facts().history as object[]), sent] } as Partial<SessionFacts>));
  const card = document.querySelector<HTMLElement>(".stage-voice .vcap.sent:not(.meas)");
  expect(card).not.toBeNull();
  expect(card!.querySelector('.balloon-tail[data-tail="card"]')).not.toBeNull();
  // Cut at the look's lines, which the card says (three here, as the reply's).
  expect(card!.style.getPropertyValue("--vcap-lines")).toBe("3");
});

test("whose words: only the agent's leaves the person's pill out, only theirs leaves the reply out, both shows both", () => {
  setCaptionsOptions({ who: "agent" });
  const store = stage("current");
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

test("the size scales the stage's caption type, the measured cards' too, lines on whole pixels", () => {
  // A desktop tile 900 × 600: the stage's type is 25.6px on 35px lines for the agent, 22.4px on 32px for the person.
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) { return this.classList.contains("stage-tile") ? 900 : 0; });
  const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) { return this.classList.contains("stage-tile") ? 600 : 0; });
  try {
    setCaptionsOptions({ size: "l" });
    stage("current");
    const style = (layer() as HTMLElement).style;
    expect(parseFloat(style.getPropertyValue("--fsA"))).toBeCloseTo(25.6 * 1.2, 5);
    expect(style.getPropertyValue("--lhA")).toBe("42px");
    expect(style.getPropertyValue("--lhP")).toBe("38px");
    act(() => setCaptionsOptions({ size: "s" }));
    expect(parseFloat(style.getPropertyValue("--fsA"))).toBeCloseTo(25.6 * 0.85, 5);
    expect(style.getPropertyValue("--lhA")).toBe("30px");
    act(() => setCaptionsOptions({ size: "m" }));
    expect(style.getPropertyValue("--lhA")).toBe("35px");
  } finally { width.mockRestore(); height.mockRestore(); }
});

test("the desktop card's docked cards keep today's look whatever the option", () => {
  stage("lower-third", {}, <div className="docked-voice"><DockedVoice /></div>);
  const card = document.querySelector(".docked-voice .vcap.agent")!;
  expect(card).not.toBeNull();
  expect(card.querySelector(".vcap-speaker")).toBeNull();
  expect(card.querySelector(".paged-text")).toHaveStyle({ "--paged-lines": "3" });
});
