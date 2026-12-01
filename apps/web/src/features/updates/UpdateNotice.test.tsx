import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { NARROW_QUERY } from "../../state/call-layout";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { fakeUpdater } from "../../test/updater";
import { CallStage } from "../call/CallStage";
import { ConversationSidebar } from "../room/ConversationSidebar";
import { SettingsDialog } from "../settings/SettingsDialog";
import { UpdateNotice, UpdateNoticeOptions } from "./UpdateNotice";
import type { UpdaterStatus } from "../../host";
import type { PairingSummary } from "../../services/device-pairing.js";
import type { LocalHostStatus, LocalHostVersion } from "../../host";

vi.mock("../../services/room-session-controller.js", () => ({}));
afterEach(() => {
  cleanup();
  for (const key of ["sidevoice.variants", "sidevoice.settings", "sidevoice.updates-checked-at"]) localStorage.removeItem(key);
  // What × hid is this test's window's.
  sessionStorage.removeItem("sidevoice.update-notice-hidden");
  delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost;
  delete (window as { sidevoiceActions?: unknown }).sidevoiceActions;
});

/* Where the room says an update waits: an inline info Alert at the top of the room's content with its other notices (V1's
 * B, decided; a value still stored for the gone variants update-notice and update-notice-look changes nothing), at every
 * width. It says the most pressing update, its action, then ×, which hides it until a newer version (the next one waiting
 * shows instead). Manual: nothing by itself — once a check found one, Version 0.4.0 available · Download; nothing while
 * it downloads (its progress is Updates'); then Sidevoice 0.4.0 is ready · Restart to update. Automatic: nothing while
 * it downloads by itself; once downloaded, the same ready. Nothing while the person's own check runs. Only this
 * computer's: a remote machine behind is its row's in Settings › Updates, never the room's; this computer's service is
 * folded into Sidevoice's row there, with no notice of its own. The steps on the app's clock, in Updates too, are
 * UpdateFlow.test.tsx. */

const local: PairingSummary = { fp: "fp-local", host: "MacBook", local: true, urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false };
const lab: PairingSummary = { fp: "fp-lab", host: "Lab box", urls: ["https://lab.example"], device_id: "d-lab", paired_at: 1_700_000_100, revoked: false };
const running: LocalHostStatus = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.8.1", api: 1 }, calls: 0, product_version: "0.8.1" };
const BEHIND: LocalHostVersion = { bridge: 3, bundled: { minor: "0.20" }, installed: { version: "0.8.1" }, core_api: 1, update: "available", latest: "0.20.2", progress: null };
const CURRENT: LocalHostVersion = { ...BEHIND, update: "current" };
const FOUND: UpdaterStatus = { state: "available", version: "0.4.0" };
const READY: UpdaterStatus = { state: "ready", version: "0.4.0" };
/** What a page may still have stored for the update-notice and update-notice-look variants, both gone: none of it changes
 *  anything. */
const NOTICES = [undefined, "title", "two-lines", "notification", "alert"] as const;
/** Two of them, for the flows: none stored, and a gone value. */
const STALE = [undefined, "notification"] as const;

/** The desktop app (a release, its updater as fakeUpdater makes it), its service as `service` says, the stage with a
 *  conversation on it (none: `stage` false) and Settings, the room's notice with the room's notices as App puts it; `notice`
 *  stored for both gone variants; `progress`, the catalogue's V9 option (UpdateNoticeOptions). */
function room({ updater = {}, service = CURRENT, remote = {}, facts = {}, stage = true, notice, sidebar = false, progress }: { updater?: Parameters<typeof fakeUpdater>[0]; service?: LocalHostVersion;
  remote?: Record<string, unknown>; facts?: Record<string, unknown>; stage?: boolean; notice?: string; sidebar?: boolean; progress?: boolean } = {}) {
  if (notice) localStorage.setItem("sidevoice.variants", JSON.stringify({ "update-notice": notice, "update-notice-look": notice }));
  const fake = fakeUpdater(updater);
  const update = vi.fn(async () => running);
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { build: { channel: "release", version: "0.3.0" }, updater: fake.updater,
    localHost: { state: vi.fn(async () => running), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null), install: vi.fn(), version: vi.fn(async () => service), update } } } });
  const reloadToUpdate = vi.fn();
  window.sidevoiceActions = { openPairing: vi.fn(), localHostDevices: vi.fn().mockResolvedValue([]), machineDevices: vi.fn().mockResolvedValue([]),
    loadHostAgents: vi.fn(), loadMachineInfo: vi.fn(), loadVoiceCatalogue: vi.fn(), reloadToUpdate } as unknown as typeof window.sidevoiceActions;
  const store = createRoomStore();
  const machines = Object.keys(remote).length ? [local, lab] : [local];
  act(() => { store.patch({ pairings: machines, machinesReady: true, inApp: true, localHostAvailable: true, localHostStatus: running, remoteHostStatus: remote as never,
    machineLinks: Object.fromEntries(machines.map((pairing) => [pairing.fp, { reach: "ok", via: "node" }])),
    ...(stage ? { callNode: "fp-local", roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
      people: [{ thread_id: "t-login", title: "Fix the slow login", available: true, reach: { state: "listening" }, node: "fp-local", machine: { host: "MacBook", id: "m1" } }] } : {}),
    ...facts } as never); });
  // As App lays it out: the conversations, the room's notices and the stage in the room's main region.
  render(<RoomProvider store={store}><UpdateNoticeOptions progress={progress}><main>{sidebar && <ConversationSidebar />}
    <div className="room-notices"><UpdateNotice /></div><CallStage /></main><SettingsDialog /></UpdateNoticeOptions></RoomProvider>);
  return { store, fake, update, reloadToUpdate };
}
const settle = () => act(async () => {});
/** The notice shown (one going is not). */
const notice = () => document.querySelector<HTMLElement>(".update-notice:not([data-leaving])");
/** Where it is: with the room's notices ("notices"), else nowhere it should be. */
const where = () => notice()?.closest(".room-notices") ? "notices" : null;
/** The notice with what failed of it. */
const home = () => notice()!.closest<HTMLElement>(".update-notice-alerts")!;
const words = () => notice()?.querySelector(".ui-alert-title")?.textContent ?? null;
const action = () => within(notice()!).getAllByRole("button")[0];
const hide = () => within(notice()!).getByRole("button", { name: /Hide until a newer version|Ocultar hasta una versión más nueva/ });
/** The notice in words: what it says · its action. */
const said = () => notice() ? `${words()} · ${action().textContent}` : null;
/** Gone, once it has left. */
const gone = () => waitFor(() => expect(document.querySelector(".update-notice")).toBeNull());

test("with the room's notices at the top of its content, whatever gone variant value is still stored: an info Alert, nothing on the stage, in the title row nor at the sidebar's foot", async () => {
  for (const picked of NOTICES) {
    room({ updater: { status: READY }, notice: picked, sidebar: true });
    await waitFor(() => expect(where()).toBe("notices"));
    expect(notice()).toHaveClass("ui-alert");
    expect(notice()).toHaveAttribute("data-tone", "accent");
    // Nothing of it on the stage: the canvas is never covered.
    expect(document.querySelector(".call-stage .update-notice, .update-anchor")).toBeNull();
    expect(document.querySelectorAll(".update-notice")).toHaveLength(1);
    expect(document.querySelector(".stage-title .update-notice, .stage-title-end, .sidebar-foot .update-notice")).toBeNull();
    // The title row as it is: the conversation's heading alone (its name over its machine, opening the call's details).
    expect([...document.querySelector(".stage-title")!.children].map((child) => child.tagName)).toEqual(["H2"]);
    // Said in a polite region of its own, which was in the page before it.
    expect(notice()!.parentElement).toHaveAttribute("role", "status");
    cleanup();
  }
}, 20_000);

test("with no conversation on the stage, the same", async () => {
  room({ updater: { status: READY }, notice: "title", stage: false });
  await waitFor(() => expect(where()).toBe("notices"));
  expect(document.querySelector(".stage-empty")).not.toBeNull();
});

test("manual, whatever update-notice value is stored: nothing by itself; once a check found one, Version 0.4.0 available · Download; Cancel while it downloads; then Sidevoice 0.4.0 is ready · Restart to update", async () => {
  for (const picked of STALE) {
    const { fake } = room({ updater: { mode: "manual" }, notice: picked });
    await settle();
    expect(notice()).toBeNull();
    await act(async () => { fake.push(FOUND); });
    await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
    expect(where()).toBe("notices");
    // Its action reads the words as its description.
    expect(within(notice()!).getByRole("button", { name: "Download", description: "Version 0.4.0 available" })).toBeInTheDocument();
    expect(fake.updater.download).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(action()); });
    expect(fake.updater.download).toHaveBeenCalledTimes(1);
    await act(async () => { fake.push({ ...FOUND, state: "downloading", progress: 0.4 }); });
    // Its progress is Updates' to show: the room offers Cancel while it downloads, then Restart when it is ready.
    expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download");
    await act(async () => { fake.push(READY); });
    await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
    expect(fake.updater.restart).not.toHaveBeenCalled();
    cleanup();
  }
});

test("automatic, whatever update-notice value is stored: nothing while the app's update is found, Cancel while it downloads by itself; once downloaded, Sidevoice 0.4.0 is ready · Restart to update, which restarts", async () => {
  for (const picked of STALE) {
    const { fake } = room({ updater: { mode: "automatic", status: FOUND }, notice: picked });
    await settle();
    expect(notice()).toBeNull();
    await act(async () => { fake.push({ ...FOUND, state: "downloading", progress: 0.4 }); });
    expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download");
    await act(async () => { fake.push(READY); });
    await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
    expect(where()).toBe("notices");
    await act(async () => { fireEvent.click(action()); });
    expect(fake.updater.restart).toHaveBeenCalledTimes(1);
    cleanup();
  }
});

test("while the person's own check runs, nothing: the notice there before goes, and comes back once the check finds it again", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND }, facts: { settingsSection: "updates" } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  let answer!: (status: UpdaterStatus) => void;
  fake.updater.check.mockImplementationOnce(() => new Promise<UpdaterStatus>((resolve) => { answer = resolve; }));
  const check = within(document.getElementById("pane-updates")!).getByRole("button", { name: "Check for updates", hidden: true });
  await act(async () => { fireEvent.click(check); });
  expect(notice()).toBeNull();
  await act(async () => { answer(FOUND); });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
});

test("a failed download (manual) is said under it, its action Retry download; a failed install, under ready, Restart to update tried again", async () => {
  const { fake } = room({ updater: { mode: "manual", status: { ...FOUND, error: { code: "update-download-failed" } } } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Retry download"));
  expect(within(home()).getByRole("alert")).toHaveTextContent("The update couldn't be downloaded.");
  // Read out at once, outside the polite region the notice is in.
  expect(within(home()).getByRole("alert").closest("[role=status]")).toBeNull();
  await act(async () => { fireEvent.click(action()); });
  expect(fake.updater.download).toHaveBeenCalledTimes(1);
  await act(async () => { fake.push({ ...READY, error: { code: "update-install-failed" } }); });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
  expect(within(home()).getByRole("alert")).toHaveTextContent("The update couldn't be installed.");
  // A failed check is Updates' to say, never the room's.
  await act(async () => { fake.push({ ...READY, error: { code: "update-check-failed" } }); });
  expect(within(home()).queryByRole("alert")).toBeNull();
});

test("×: hidden until a newer version, not as the same one moves on; focus goes to the room's main region, never on the stage's chips; a new window shows it again", async () => {
  for (const picked of STALE) {
    const { fake } = room({ updater: { mode: "manual", status: FOUND }, notice: picked });
    await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
    // The × at its end, inside it.
    expect(notice()!.lastElementChild).toContainElement(hide());
    act(() => hide().focus());
    await act(async () => { fireEvent.click(hide()); });
    expect(notice()).toBeNull();
    await gone();
    expect(document.activeElement).toBe(within(document.body).getByRole("main"));
    // The same update, downloaded: still hidden.
    await act(async () => { fake.push(READY); });
    expect(notice()).toBeNull();
    // A newer one: shown.
    await act(async () => { fake.push({ state: "ready", version: "0.4.1" }); });
    await waitFor(() => expect(said()).toBe("Sidevoice 0.4.1 is ready · Restart to update"));
    cleanup();
    // A new window (the app restarted) starts over.
    sessionStorage.removeItem("sidevoice.update-notice-hidden");
    room({ updater: { mode: "manual", status: FOUND }, notice: picked });
    await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
    cleanup();
  }
});

test("× hides the update it says; the next one waiting shows in its place — the page's Reload; a remote machine's never", async () => {
  const { reloadToUpdate } = room({ updater: { mode: "manual", status: READY }, facts: { webUpdate: "b2" },
    remote: { [lab.fp]: { state: "connected", checkedAt: 1, version: "0.19.2" } } });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
  await act(async () => { fireEvent.click(hide()); });
  await waitFor(() => expect(said()).toBe("A new version of Sidevoice is ready · Reload"));
  expect(action()).toHaveAccessibleName("Reload Sidevoice");
  await act(async () => { fireEvent.click(action()); });
  expect(reloadToUpdate).toHaveBeenCalledTimes(1);
  await act(async () => { fireEvent.click(hide()); });
  // Nothing of this computer's waits: the remote machine behind is not the room's to say.
  await gone();
  await settle();
  expect(document.querySelector(".update-notice")).toBeNull();
});

test("a remote machine out of date, alone: no notice, with or without a conversation on the stage — its row in Settings › Updates says it", async () => {
  for (const picked of STALE) for (const stage of [true, false]) {
    room({ notice: picked, stage, facts: { settingsSection: "updates" },
      remote: { [lab.fp]: { state: "connected", checkedAt: 1, version: "0.19.2" } } });
    const row = await waitFor(() => { const found = document.querySelector<HTMLElement>("#pane-updates [data-machine-row]:not([data-machine-row=local])"); expect(found).not.toBeNull(); return found!; });
    expect(row).toHaveTextContent("Lab box");
    expect(row).toHaveTextContent("Out of date");
    await settle();
    expect(document.querySelector(".update-notice")).toBeNull();
    cleanup();
  }
});

test("this computer's service out of date: no notice of its own — the app updates it by itself, and its card says where it stands; with a remote machine out of date too, still none", async () => {
  for (const picked of STALE) {
    room({ service: BEHIND, notice: picked, facts: { settingsSection: "updates" } });
    await waitFor(() => expect(document.querySelector("#pane-updates [data-machine-row=local]")).toHaveTextContent("Out of date"));
    await settle();
    expect(document.querySelector(".update-notice")).toBeNull();
    expect(within(document.getElementById("pane-updates")!).queryByRole("button", { name: /Update Sidevoice/, hidden: true })).toBeNull();
    cleanup();
  }
  room({ service: BEHIND, remote: { [lab.fp]: { state: "connected", checkedAt: 1, version: "0.19.2" } } });
  await settle();
  expect(document.querySelector(".update-notice")).toBeNull();
});

test("this computer's app update shows next to a remote machine behind: the app's, never the machine's", async () => {
  room({ updater: { mode: "manual", status: FOUND }, service: BEHIND, remote: { [lab.fp]: { state: "connected", checkedAt: 1, version: "0.19.2" } } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  await act(async () => { fireEvent.click(hide()); });
  await gone();
  await settle();
  expect(document.querySelector(".update-notice")).toBeNull();
});

test("× spent once the app says none waits (idle): the same version found again shows", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  await act(async () => { fireEvent.click(hide()); });
  await gone();
  await act(async () => { fake.push(READY); });
  expect(notice()).toBeNull();
  await act(async () => { fake.push({ state: "idle" }); });
  await waitFor(() => expect(sessionStorage.getItem("sidevoice.update-notice-hidden")).toBe("[]"));
  await act(async () => { fake.push(FOUND); });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
});

test("in Spanish: Versión 0.4.0 disponible · Descargar, then Sidevoice 0.4.0 está listo · Reiniciar para actualizar; its × Ocultar hasta una versión más nueva", async () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  const { fake } = room({ updater: { mode: "manual", status: FOUND } });
  await waitFor(() => expect(said()).toBe("Versión 0.4.0 disponible · Descargar"));
  await act(async () => { fake.push(READY); });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 está listo · Reiniciar para actualizar"));
  expect(hide()).toBeInTheDocument();
});

test("it goes at once, as the room's other notices: out of reach for the moment focus takes to move on, then gone; under reduced motion too", async () => {
  for (const reduced of [false, true]) {
    const matchMedia = window.matchMedia;
    if (reduced) window.matchMedia = ((media: string) => ({ ...matchMedia(media), matches: media.includes("reduce") })) as typeof window.matchMedia;
    const { fake } = room({ updater: { mode: "manual", status: FOUND } });
    await waitFor(() => expect(notice()).not.toBeNull());
    // Going (synchronously, before its moment is up), it is out of reach.
    act(() => { fake.push({ state: "idle" }); });
    expect(document.querySelector(".update-notice")).toHaveAttribute("inert");
    expect(document.querySelector(".update-notice")).toHaveAttribute("data-leaving");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(document.querySelector(".update-notice")).toBeNull();
    window.matchMedia = matchMedia;
    cleanup();
  }
});

test("on a phone too, with the room's notices (as every notice in that stack)", async () => {
  const matchMedia = window.matchMedia;
  window.matchMedia = ((media: string) => ({ ...matchMedia(media), matches: media === NARROW_QUERY })) as typeof window.matchMedia;
  onTestFinished(() => { window.matchMedia = matchMedia; });
  for (const picked of STALE) {
    room({ updater: { status: READY }, notice: picked });
    await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
    expect(where()).toBe("notices");
    cleanup();
  }
  // The page's own new build, in a call (a phone's page reloads by itself out of one): its Reload.
  room({ facts: { webUpdate: "b2" } });
  await waitFor(() => expect(said()).toBe("A new version of Sidevoice is ready · Reload"));
});

test("its shape: the same words, action, × and failure; its action carrying its icon; × hides it for its version, focus to the room's main region", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  expect(action().querySelector("svg")).not.toBeNull();
  expect(within(notice()!).getByRole("button", { name: "Download", description: "Version 0.4.0 available" })).toBeInTheDocument();
  await act(async () => { fireEvent.click(action()); });
  expect(fake.updater.download).toHaveBeenCalledTimes(1);
  await act(async () => { fake.push({ ...FOUND, error: { code: "update-download-failed" } }); });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Retry download"));
  expect(within(home()).getByRole("alert")).toHaveTextContent("The update couldn't be downloaded.");
  act(() => hide().focus());
  await act(async () => { fireEvent.click(hide()); });
  await gone();
  expect(document.activeElement).toBe(within(document.body).getByRole("main"));
  await act(async () => { fake.push(READY); });
  expect(notice()).toBeNull();
});

test("another update arriving while one is going shows at once, not as one going", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  act(() => { fake.push({ state: "idle" }); });
  expect(document.querySelector(".update-notice[data-leaving]")).not.toBeNull();
  act(() => { fake.push({ state: "available", version: "0.4.1" }); });
  expect(said()).toBe("Version 0.4.1 available · Download");
  expect(document.querySelector(".update-notice[data-leaving]")).toBeNull();
  expect(notice()).not.toHaveAttribute("inert");
});

test("its polite region is in the page before anything is said in it, and reads only what is added or changed in it", async () => {
  const { fake } = room({ updater: { mode: "manual" } });
  await settle();
  const region = document.querySelector<HTMLElement>(".room-notices [role=status]")!;
  expect(region).toBeEmptyDOMElement();
  expect(region).toHaveAttribute("aria-atomic", "false");
  await act(async () => { fake.push(FOUND); });
  await waitFor(() => expect(region).toContainElement(notice()));
});

/* V9's open A/B: while it downloads, the download's progress bar in the alert's body (the catalogue's UpdateNoticeOptions
 * progress), or none (the app's, until the operator picks). */

test("while it downloads, no progress bar in the room by default: its progress is Settings › Updates' to show", async () => {
  room({ updater: { mode: "manual", status: { ...FOUND, state: "downloading", progress: 0.4 } } });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download"));
  expect(within(notice()!).queryByRole("progressbar")).toBeNull();
});

test("V9 with its bar: in the alert's body under the words while it downloads, at its figure, named by the words, silent; moving without a figure; gone once ready", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND }, progress: true });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  // Not before it downloads.
  expect(within(notice()!).queryByRole("progressbar")).toBeNull();
  await act(async () => { fake.push({ ...FOUND, state: "downloading", progress: 0.42 }); });
  const bar = within(notice()!).getByRole("progressbar");
  expect(bar.closest(".ui-alert-body")).not.toBeNull();
  expect(bar).toHaveAttribute("aria-valuenow", "42");
  expect(bar).toHaveAccessibleName("Sidevoice 0.4.0 · Downloading…");
  // Its figure in sight; its words the title's alone (the bar's label is for assistive technology).
  expect(notice()!.querySelector(".ui-progress-label")).toHaveClass("sr-only");
  expect(notice()!.querySelector(".ui-progress-amount")).toHaveTextContent(/42\s?%/);
  // Silent: no region of its own, nothing written for a screen reader as it moves on, and the notice's region is off
  // over it (neither its arrival nor its figure read out there).
  expect(bar.closest("[aria-live]")).toHaveAttribute("aria-live", "off");
  expect(notice()!.querySelectorAll("[aria-live]:not([aria-live=off])")).toHaveLength(0);
  await act(async () => { fake.push({ ...FOUND, state: "downloading", progress: 0.8 }); });
  expect(within(notice()!).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "80");
  expect(notice()!.querySelector(".ui-progress .sr-only:not(.ui-progress-label)")).toBeNull();
  // The words and the action as without it.
  expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download");
  await act(async () => { fake.push({ ...FOUND, state: "downloading" }); });
  expect(within(notice()!).getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
  await act(async () => { fake.push(READY); });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 is ready · Restart to update"));
  expect(within(notice()!).queryByRole("progressbar")).toBeNull();
});

test("one notice as a conversation comes on the stage: the same element, said once, not again", async () => {
  const { store } = room({ updater: { status: READY }, stage: false });
  await waitFor(() => expect(where()).toBe("notices"));
  const before = notice();
  act(() => { store.patch({ callNode: "fp-local", roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
    people: [{ thread_id: "t-login", title: "Fix the slow login", available: true, reach: { state: "listening" }, node: "fp-local", machine: { host: "MacBook", id: "m1" } }] } as never); });
  await waitFor(() => expect(document.querySelector(".stage-title")).not.toBeNull());
  expect(where()).toBe("notices");
  expect(notice()).toBe(before);
});

test("only the action under way is busy: Cancel download can be pressed while the Download asked for has not answered", async () => {
  const { fake } = room({ updater: { mode: "manual", status: FOUND } });
  await waitFor(() => expect(said()).toBe("Version 0.4.0 available · Download"));
  fake.updater.download.mockImplementationOnce(() => new Promise<UpdaterStatus>(() => {}));
  await act(async () => { fireEvent.click(action()); });
  expect(action()).toHaveAttribute("aria-busy", "true");
  await act(async () => { fake.push({ ...FOUND, state: "downloading", progress: 0.1 }); });
  expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download");
  expect(action()).not.toHaveAttribute("aria-busy");
  await act(async () => { fireEvent.click(action()); });
  expect(fake.updater.cancel).toHaveBeenCalledTimes(1);
});

test("focus in what failed of it (its Details) as the notice goes moves on to the room's main region, never to nothing", async () => {
  const { fake } = room({ updater: { mode: "manual", status: { ...FOUND, state: "downloading", progress: 0.4 } } });
  await waitFor(() => expect(said()).toBe("Sidevoice 0.4.0 · Downloading… · Cancel download"));
  fake.updater.cancel.mockRejectedValueOnce(new Error("disk full"));
  await act(async () => { fireEvent.click(action()); });
  const details = within(within(home()).getByRole("alert")).getByRole("button", { name: "Details" });
  act(() => details.focus());
  act(() => { fake.push({ state: "idle" }); });
  // It goes with the notice, out of reach as it does.
  expect(document.querySelector(".update-notice-error")).toHaveAttribute("inert");
  expect(document.activeElement).toBe(within(document.body).getByRole("main"));
  await gone();
  expect(document.querySelector(".update-notice-error")).toBeNull();
});
