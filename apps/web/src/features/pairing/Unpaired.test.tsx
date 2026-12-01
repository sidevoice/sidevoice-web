import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore, type RoomStore } from "../../state/room-store";
import type { SessionFacts } from "../../state/room-session-state.js";
import { markSetUp } from "../../test/onboarding";
import { UnpairedLookScope, applyUnpairedLook, type UnpairedLook } from "../../lib/unpaired-look";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* "This device is not paired with any machine. Pair it to join." where the call's space shows the call (the desktop app, this
 * computer's service there, no pairing with it yet), in each option of the open decision (V11, lib/unpaired-look.ts): today the
 * join's line says it; A an inline warning in the room's notices with Pair a machine and a ×; B the stage itself, Sidevoice's
 * creature resting, the sentence and a primary Pair a machine. Each Pair a machine opens the pairing dialog. */

const WHOLE_APP_MS = 15_000;
const UNPAIRED = "This device is not paired with any machine. Pair it to join.";
const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const IN_THE_APP_UNPAIRED = { machinesReady: true, inApp: true, localHostAvailable: true, localHostStatus: RUNNING, pairings: [], machineLinks: {}, people: [] };
const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d", paired_at: 1, revoked: false };

let openPairing: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  markSetUp();
  openPairing = vi.fn();
  window.sidevoiceActions = { openPairing, loadVoiceCatalogue: vi.fn().mockResolvedValue(undefined) } as unknown as typeof window.sidevoiceActions;
});
afterEach(() => { cleanup(); applyUnpairedLook(document.documentElement, "current"); delete window.sidevoiceActions; localStorage.clear(); });

function room(facts: Record<string, unknown> = IN_THE_APP_UNPAIRED, look?: UnpairedLook): RoomStore {
  const store = createRoomStore();
  act(() => store.patch(facts as Partial<SessionFacts>));
  render(look ? <UnpairedLookScope look={look}><App store={store} /></UnpairedLookScope> : <App store={store} />);
  return store;
}

const line = () => document.getElementById("join-status")!;
const notice = () => document.querySelector<HTMLElement>(".unpaired-notice");
const stageState = () => document.querySelector<HTMLElement>(".stage-unpaired");

test("today's, the default: the join's line says it as a standing note; no notice, and the stage asks to choose a conversation", () => {
  room();
  expect(line()).toBeVisible();
  expect(line()).toHaveTextContent(UNPAIRED);
  expect(line().querySelector(".sr-only")).toBeNull();
  expect(notice()).toBeNull();
  expect(stageState()).toBeNull();
  expect(document.querySelector(".stage-empty")).not.toBeNull();
}, WHOLE_APP_MS);

test("A: an inline warning in the room's notices, Pair a machine opening the pairing dialog, and a ×; the join's line says nothing", () => {
  const store = room(IN_THE_APP_UNPAIRED, "alert");
  expect(line()).not.toBeVisible();
  const alert = notice()!;
  expect(alert).toHaveAttribute("data-tone", "warning");
  expect(alert).toHaveTextContent(UNPAIRED);
  expect(alert.closest("[role=status]")).not.toBeNull();
  fireEvent.click(within(alert).getByRole("button", { name: "Pair a machine" }));
  expect(openPairing).toHaveBeenCalledTimes(1);
  // Put away, it stays away while the device stays unpaired; paired, then unpaired again, it is said again.
  fireEvent.click(within(alert).getByRole("button", { name: "Close notice" }));
  expect(notice()).toBeNull();
  act(() => store.patch({ now: 1 } as Partial<SessionFacts>));
  expect(notice()).toBeNull();
  act(() => store.patch({ pairings: [NUC], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } } as Partial<SessionFacts>));
  expect(notice()).toBeNull();
  act(() => store.patch({ pairings: [], machineLinks: {} } as Partial<SessionFacts>));
  expect(notice()).toHaveTextContent(UNPAIRED);
}, WHOLE_APP_MS);

test("B: the stage is the state — the creature resting, the sentence, a primary Pair a machine; the line says it to screen readers only", () => {
  room(IN_THE_APP_UNPAIRED, "stage");
  const stage = stageState()!;
  expect(stage).toHaveTextContent(UNPAIRED);
  expect(stage.querySelector(".stage-unpaired-figure[data-avatar-state=idle]")).not.toBeNull();
  const pair = within(stage).getByRole("button", { name: "Pair a machine" });
  expect(pair).toHaveClass("ui-button--primary");
  fireEvent.click(pair);
  expect(openPairing).toHaveBeenCalledTimes(1);
  expect(document.querySelector(".stage-empty")).toBeNull();
  expect(notice()).toBeNull();
  // Still the line's polite region, read out as it comes, as today; out of sight.
  expect(line()).toHaveAttribute("role", "status");
  expect(line().querySelector(".sr-only")).toHaveTextContent(UNPAIRED);
}, WHOLE_APP_MS);

test("A and B take only that sentence: a paired machine that is away is still the join line's note, in every option", () => {
  const away = { ...IN_THE_APP_UNPAIRED, localHostAvailable: false, inApp: false, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "away", via: "" } } };
  for (const look of ["alert", "stage"] as const) {
    room(away, look);
    expect(line()).toBeVisible();
    expect(line()).toHaveTextContent(/“NUC” cannot be reached by any route/);
    expect(line().querySelector(".sr-only")).toBeNull();
    expect(notice()).toBeNull();
    expect(stageState()).toBeNull();
    cleanup();
  }
}, WHOLE_APP_MS);

test("the page's root decides when no scope does, followed live", async () => {
  room();
  expect(notice()).toBeNull();
  await act(async () => { applyUnpairedLook(document.documentElement, "alert"); });
  expect(notice()).toHaveTextContent(UNPAIRED);
  await act(async () => { applyUnpairedLook(document.documentElement, "stage"); });
  expect(notice()).toBeNull();
  expect(stageState()).toHaveTextContent(UNPAIRED);
  await act(async () => { applyUnpairedLook(document.documentElement, "current"); });
  expect(stageState()).toBeNull();
  expect(line()).toHaveTextContent(UNPAIRED);
}, WHOLE_APP_MS);
