import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore, type RoomStore } from "../../state/room-store";
import type { SessionFacts } from "../../state/room-session-state.js";
import { markSetUp } from "../../test/onboarding";
import { AGENT_TO_COME, avatarFor } from "../avatar/avatar-spec";
import { avatarColor } from "../avatar/bicho-draw";

vi.mock("../../services/room-session-controller.js", () => ({}));
// The creatures' host (creature/host.ts; the test's DOM has no WebGL): what it is asked to draw, and whether it was let go.
const host = vi.hoisted(() => ({ lives: [] as Array<{ opts: Record<string, unknown>; disposed: boolean }> }));
vi.mock("../avatar/creature/host", () => ({
  creaturesDrawable: () => true,
  onCreaturesChange: () => () => {},
  mountCreature: (opts: Record<string, unknown>) => {
    const live = { opts, disposed: false };
    host.lives.push(live);
    return { setMood() {}, setMoving() {}, dispose: () => { live.disposed = true; } };
  },
  faceBox: () => ({ l: 0, r: 144, t: 0, b: 144, w: 144, h: 144 }),
  drawFace: () => () => {},
}));

/* "This device is not paired with any machine. Pair it to join." where the call's space shows the call (the desktop app, this
 * computer's service there, no pairing with it yet): the stage itself is the state (decided, V11 B) — a creature at rest, the
 * room's agent's when it lists a conversation, else the agent to come, never the Sidevoice mascot; the sentence; a primary Pair a
 * machine that opens the pairing dialog. The join's line says it to screen readers only, and nothing else in the room says it. */

const WHOLE_APP_MS = 15_000;
const UNPAIRED = "This device is not paired with any machine. Pair it to join.";
const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const IN_THE_APP_UNPAIRED = { machinesReady: true, inApp: true, localHostAvailable: true, localHostStatus: RUNNING, pairings: [], machineLinks: {}, people: [] };
const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d", paired_at: 1, revoked: false };
/** A conversation the room still lists, on a machine this device is no longer paired with. */
const LISTED = { thread_id: "t-web", title: "sidevoice-web", node: NUC.fp, available: true, reach: { state: "listening" } };
const LISTED_KEY = "fp-nuc|t-web";

let openPairing: ReturnType<typeof vi.fn>;
beforeEach(() => {
  host.lives.length = 0;
  localStorage.clear();
  markSetUp();
  openPairing = vi.fn();
  window.sidevoiceActions = { openPairing, loadVoiceCatalogue: vi.fn().mockResolvedValue(undefined) } as unknown as typeof window.sidevoiceActions;
});
afterEach(() => { cleanup(); delete window.sidevoiceActions; localStorage.clear(); });

function room(facts: Record<string, unknown> = IN_THE_APP_UNPAIRED): RoomStore {
  const store = createRoomStore();
  act(() => store.patch(facts as Partial<SessionFacts>));
  render(<App store={store} />);
  return store;
}

const line = () => document.getElementById("join-status")!;
const stageState = () => document.querySelector<HTMLElement>(".stage-unpaired");
const figure = () => stageState()!.querySelector<HTMLElement>(".stage-unpaired-figure .sv-avatar")!;
const tone = (element: HTMLElement) => element.style.getPropertyValue("--av-color");
/** The host is loaded on first use (a dynamic import): lets it land. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

test("the stage is the state: the agent to come at rest, the sentence, a primary Pair a machine; the line says it to screen readers only", () => {
  room();
  const stage = stageState()!;
  expect(stage).toHaveTextContent(UNPAIRED);
  // A creature, drawn as every agent's is (the creature, not the engine's mascot), at rest, in the tile's colour.
  expect(figure()).toHaveAttribute("data-style", "creature");
  expect(figure()).toHaveAttribute("data-avatar-state", "idle");
  expect(figure()).toHaveAttribute("aria-hidden", "true");
  expect(tone(figure())).toBe(avatarColor(AGENT_TO_COME));
  expect(tone(stage)).toBe(avatarColor(AGENT_TO_COME));
  expect(stage.querySelector("[data-style=bichos], [data-kind=sidevoice]")).toBeNull();
  const pair = within(stage).getByRole("button", { name: "Pair a machine" });
  expect(pair).toHaveClass("ui-button--primary");
  fireEvent.click(pair);
  expect(openPairing).toHaveBeenCalledTimes(1);
  expect(document.querySelector(".stage-empty")).toBeNull();
  // Said once: no notice in the room's notices.
  expect(document.querySelector(".room-notices")).not.toHaveTextContent(UNPAIRED);
  // Still the line's polite region, read out as it comes; out of sight.
  expect(line()).toHaveAttribute("role", "status");
  expect(line().querySelector(".sr-only")).toHaveTextContent(UNPAIRED);
}, WHOLE_APP_MS);

test("with a conversation listed, its agent's creature stands there instead, at rest", () => {
  expect(avatarColor(avatarFor(LISTED_KEY))).not.toBe(avatarColor(AGENT_TO_COME));
  room({ ...IN_THE_APP_UNPAIRED, people: [LISTED] });
  const stage = stageState()!;
  expect(stage).toHaveTextContent(UNPAIRED);
  expect(figure()).toHaveAttribute("data-style", "creature");
  expect(figure()).toHaveAttribute("data-avatar-state", "idle");
  expect(tone(figure())).toBe(avatarColor(avatarFor(LISTED_KEY)));
  expect(tone(stage)).toBe(avatarColor(avatarFor(LISTED_KEY)));
}, WHOLE_APP_MS);

test("only that sentence: a paired machine that is away is still the join line's note, and the stage is the room's", () => {
  room({ ...IN_THE_APP_UNPAIRED, localHostAvailable: false, inApp: false, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "away", via: "" } } });
  expect(line()).toBeVisible();
  expect(line()).toHaveTextContent(/“NUC” cannot be reached by any route/);
  expect(line().querySelector(".sr-only")).toBeNull();
  expect(stageState()).toBeNull();
}, WHOLE_APP_MS);

test("paired, the stage is the room's again; paired with nothing again, it is the state again", () => {
  const store = room();
  expect(stageState()).not.toBeNull();
  act(() => store.patch({ pairings: [NUC], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } } as Partial<SessionFacts>));
  expect(stageState()).toBeNull();
  expect(line().querySelector(".sr-only")).toBeNull();
  act(() => store.patch({ pairings: [], machineLinks: {} } as Partial<SessionFacts>));
  expect(stageState()).toHaveTextContent(UNPAIRED);
}, WHOLE_APP_MS);

test("its creature is drawn as the New conversation panel's: sharp at its box's size, held still; let go once a machine is paired", async () => {
  const store = room();
  await settle();
  const drawn = host.lives.filter((live) => live.opts.seed === AGENT_TO_COME.seed);
  expect(drawn).toHaveLength(1);
  expect(drawn[0].opts).toMatchObject({ framing: "face", sharp: true, whole: false, moving: false, mood: "idle" });
  act(() => store.patch({ pairings: [NUC], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } } as Partial<SessionFacts>));
  await settle();
  expect(drawn[0].disposed).toBe(true);
}, WHOLE_APP_MS);
