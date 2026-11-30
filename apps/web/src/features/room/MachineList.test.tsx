import { expect, onTestFinished, test, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MachineList, ThisComputerSettings } from "./MachineList";
import { NoMachineScreen } from "../pairing/NoMachineScreen";
import { LocalHostBanner } from "../settings/LocalHostBanner";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import type { HostDeviceView } from "../../state/room-types";
import type { PairingSummary } from "../../services/device-pairing.js";
import type { LocalHostBridge, LocalHostStatus, LocalHostVersion, LocalPairingCode } from "../../host";
import { fakeUpdater } from "../../test/updater";
import { localHostInstallController } from "../../services/local-host-install";
import { CONNECTOR_INSTALL } from "../pairing/connector-commands";

vi.mock("../../services/room-session-controller.js", () => ({}));


const paired = (extra: Partial<PairingSummary> = {}): PairingSummary => ({
  fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"],
  device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false, ...extra,
});
const local = paired({ fp: "fp-local", host: "MacBook", local: true, urls: ["http://127.0.0.1:45781"], device_id: "d-local" });
const running: LocalHostStatus = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.1.0", api: 1 }, calls: 0 };

function setBridge(bridge: Partial<LocalHostBridge>) {
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { localHost: {
    state: vi.fn(async () => running), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null), ...bridge,
  } } } });
}

function actions() {
  const done = { openPairing: vi.fn(), localHostDevices: vi.fn().mockResolvedValue([]), revokeLocalHostDevice: vi.fn().mockResolvedValue(undefined) };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  return done;
}

/** A machine's entry under Machines (MachineNav), as the pane repeats it. */
const entry = (name: string) => document.querySelector<HTMLElement>(`.machines-inline .machine-entry[data-name="${name}"]`)!;
/** This device's own section, where it can host: its page, with no entry to choose under Remote machines. */
const thisDevice = () => document.getElementById("this-computer")!;
/** Settings' panes about machines, as a device that can host has them: This device, then Remote machines. */
const Panes = () => <><ThisComputerSettings /><MachineList /></>;


/** Settings' Machines, drawn with `facts`. A machine's page is open — the first remote one — unless the facts say `machinesView`
 *  (`{ machine: null }`: the overview, which is what Remote machines opens first). */
function room(pairings: PairingSummary[], facts: Record<string, unknown> = {}) {
  const store = createRoomStore();
  const first = pairings.find((item) => !item.local)?.fp ?? null;
  act(() => { store.patch({ pairings, machinesAt: 1_700_086_400_000, machinesView: { machine: first },
    machinesReady: true, localHostAvailable: pairings.some((item) => item.local), inApp: pairings.some((item) => item.local), localHostStatus: running, ...facts }); });
  render(<RoomProvider store={store}><Panes /></RoomProvider>);
  return store;
}

test("the local host is This device's; every remote row says Online however it is reached, never a route, and no machine is to be chosen", async () => {
  actions();
  const other = paired({ fp: "fp-other", host: "Other PC" });
  room([local, paired(), other], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-other": { reach: "ok", via: "node" } } });
  expect(thisDevice().querySelector('.host-detail[aria-label="MacBook"]')).not.toBeNull();
  const rows = [...document.querySelectorAll(".machines-inline .machine-entry")];
  expect(rows).toHaveLength(2);
  // Through the room or directly, the same word: how it is reached is not said while the relay is not shipping.
  expect(rows[0].getAttribute("aria-label")).toBe("NUC, Online");
  expect(rows[0].getAttribute("aria-label")).not.toMatch(/room|nuc-1|fingerprint|relay/i);
  expect(rows[0]).toHaveAttribute("title", "NUC · Online");
  expect(rows[1].getAttribute("aria-label")).toBe("Other PC, Online");
  expect(rows[1]).toHaveAttribute("title", "Other PC · Online");
  expect(rows.some((row) => row.hasAttribute("data-in-use"))).toBe(false);
  // Every machine is live at once: no page says In use or offers Use.
  for (const name of ["NUC", "Other PC"]) {
    await act(async () => { entry(name).click(); });
    expect(screen.queryByRole("button", { name: /^Use / })).toBeNull();
    expect(screen.queryByText(/In use/)).toBeNull();
  }
});

test("an unreachable remote machine only says Offline, and can still be forgotten, told when it's back", () => {
  const done = { ...actions(), machineDevices: vi.fn(), forgetMachine: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "away", via: "" } } });
  expect(document.querySelector(".machines-inline .machine-entry")?.getAttribute("aria-label")).toBe("NUC, Offline");
  expect(screen.queryByRole("button", { name: /Retry NUC/ })).toBeNull();
  // Its list can't be read, so no row of this device's: Forget is offered on its own, and never waits on the machine.
  expect(done.machineDevices).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Forget NUC" }));
  expect(screen.getByRole("group", { name: "Forget NUC" })).toHaveTextContent("NUC is offline: it will be told when it’s back.");
  fireEvent.click(screen.getByRole("button", { name: "Yes, forget" }));
  expect(done.forgetMachine).toHaveBeenCalledWith("fp-nuc");
});

test("This device offers local setup when no local host is projected; Remote machines keeps remote pairing", async () => {
  const install = vi.fn();
  const done = actions();
  setBridge({ install });
  onTestFinished(() => localHostInstallController.clear());
  room([paired()], { localHostStatus: { state: "absent" }, localHostAvailable: true, inApp: true });

  // The setup's two ways: the app's Prepare, then I'll do it myself, closed.
  const device = within(thisDevice());
  expect(device.getByText("This computer isn't prepared yet.")).toBeInTheDocument();
  expect(device.getByText("To use the agents on this computer, Sidevoice needs a background service.")).toBeInTheDocument();
  expect(device.getByRole("button", { name: "Prepare this computer" })).toHaveClass("ui-button--primary");
  expect(device.getByRole("button", { name: "I’ll do it myself" })).toHaveAttribute("aria-expanded", "false");
  expect(thisDevice().querySelector(".ui-snippet")).toBeNull();
  expect(document.getElementById("machines")!.querySelector(".local-install-entry")).toBeNull();
  await act(async () => { screen.getAllByRole("button", { name: "Add a remote machine" })[0].click(); });
  expect(done.openPairing).toHaveBeenCalledOnce();
  expect(install).not.toHaveBeenCalled();
  // Opened: the command, and the wait for this computer.
  await act(async () => { device.getByRole("button", { name: "I’ll do it myself" }).click(); });
  expect([...thisDevice().querySelectorAll(".ui-snippet code")].map((code) => code.textContent)).toEqual(["npx sidevoice@latest install"]);
  expect(thisDevice().querySelector(".prepare-here-wait")).toHaveTextContent("Waiting for the Sidevoice service…");
  await act(async () => { device.getByRole("button", { name: "I’ll do it myself" }).click(); });
  expect(thisDevice().querySelector(".ui-snippet")).toBeNull();
  // The app's install failing (this one answers nothing usable): what failed, Retry, and the command open by itself.
  await act(async () => { device.getByRole("button", { name: "Prepare this computer" }).click(); });
  expect(install).toHaveBeenCalledOnce();
  expect(thisDevice().querySelector(".local-install-panel")).toHaveAttribute("data-phase", "failed");
  expect(device.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  expect(device.queryByRole("button", { name: "Prepare this computer" })).toBeNull();
  expect(device.getByRole("button", { name: "I’ll do it myself" })).toHaveAttribute("aria-expanded", "true");
  expect([...thisDevice().querySelectorAll(".ui-snippet code")].map((code) => code.textContent)).toEqual(["npx sidevoice@latest install"]);
});

test("This device, where the app does not install Sidevoice itself, offers the install command to run here instead", () => {
  actions();
  setBridge({});
  room([paired()], { localHostStatus: { state: "absent" }, localHostAvailable: true, inApp: true });

  expect(within(thisDevice()).queryByRole("button", { name: /^(Use agents on|Prepare) this computer$/ })).toBeNull();
  // The only way: shown as it is, nothing to open.
  expect(within(thisDevice()).queryByRole("button", { name: "I’ll do it myself" })).toBeNull();
  expect([...thisDevice().querySelectorAll(".ui-snippet code")].map((code) => code.textContent)).toEqual(["npx sidevoice@latest install"]);
  expect(within(thisDevice()).getByText("You can also ask one of your agents to run it for you.")).toBeInTheDocument();
  expect(thisDevice().querySelector(".prepare-here-wait")).toHaveTextContent("Waiting for the Sidevoice service…");
  expect(document.getElementById("machines")!.querySelector(".local-install-entry")).toBeNull();
});

test("an existing stopped local R1 host keeps its page and does not show the install CTA", () => {
  actions();
  setBridge({ install: vi.fn() });
  room([local], { localHostStatus: { state: "stopped-by-person", installed: true, reachable: false } });

  expect(thisDevice().querySelector('.host-detail[aria-label="MacBook"]')).not.toBeNull();
  expect(screen.queryByRole("button", { name: /^(Use agents on|Prepare) this computer$/ })).toBeNull();
});

test("an already-running local R1 host is shown without starting another install", () => {
  const install = vi.fn();
  setBridge({ install });
  actions();
  room([local], { localHostStatus: running });

  expect(thisDevice().querySelector('.host-detail[aria-label="MacBook"]')).not.toBeNull();
  expect(screen.queryByRole("button", { name: /^(Use agents on|Prepare) this computer$/ })).toBeNull();
  expect(install).not.toHaveBeenCalled();
});

test("a failed local R1 host stays on the existing machine path instead of the no-machine screen", () => {
  setBridge({ install: vi.fn() });
  const store = createRoomStore();
  act(() => store.patch({ pairings: [local], machinesReady: true, localHostAvailable: true, inApp: true,
    localHostStatus: { state: "failed", installed: true, failure: { key: "start.failed" } } }));
  render(<RoomProvider store={store}><NoMachineScreen /></RoomProvider>);

  expect(screen.queryByRole("heading", { name: "No machine connected" })).toBeNull();
});

test("a remote that does not answer says Offline while another answers: each row says its own link", () => {
  actions();
  const other = paired({ fp: "fp-other", host: "Other PC" });
  room([local, paired(), other], { machineLinks: { "fp-nuc": { reach: "offline", via: "" }, "fp-other": { reach: "ok", via: "node" } } });
  const rows = [...document.querySelectorAll(".machines-inline .machine-entry")];
  expect(rows[0].getAttribute("aria-label")).toBe("NUC, Offline");
  expect(rows[1].getAttribute("aria-label")).toBe("Other PC, Online");
});

test("local F6 status shows only supported service actions", async () => {
  const serviceInstall = vi.fn().mockResolvedValue(undefined);
  setBridge({ serviceInstall, start: undefined, restart: undefined, stop: undefined });
  actions();
  room([local], { localHostStatus: { state: "not-installed", installed: false, service: "none" } });
  expect(screen.getByRole("heading", { name: "Sidevoice service" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Paired devices" })).toBeInTheDocument();
  expect(document.querySelector(".host-status-summary")).toHaveTextContent("The service is installed, but doesn't start by itself.");
  // Not installed: its one action is Start, which installs the service; Start at sign-in comes once there is one.
  expect(screen.getAllByRole("button", { name: "Start" })).toHaveLength(1);
  expect(screen.queryByRole("switch", { name: "Start at sign-in" })).toBeNull();
  expect(screen.queryByRole("button", { name: /agent/i })).toBeNull();
  expect(screen.queryByRole("button", { name: /copy from another machine/i })).toBeNull();
  expect(screen.queryByRole("button", { name: /^(Use agents on|Prepare) this computer$/ })).toBeNull();
  await act(async () => { screen.getByRole("button", { name: "Start" }).click(); });
  expect(serviceInstall).toHaveBeenCalledOnce();
});

test("incompatible, this computer's card ends on Update it: and the install command follows; the banner, with no command, says it without", () => {
  setBridge({ serviceInstall: vi.fn() });
  actions();
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local], machinesAt: 1_700_086_400_000, machinesReady: true, localHostAvailable: true, inApp: true,
    localHostStatus: { ...running, state: "incompatible", reachable: false } }); });
  render(<RoomProvider store={store}><Panes /><LocalHostBanner /></RoomProvider>);
  const card = thisDevice().querySelector<HTMLElement>(".host-status-card")!;
  expect(within(card).getByRole("heading", { name: "Sidevoice service" })).toBeInTheDocument();
  const summary = card.querySelector(".host-status-summary")!;
  expect(summary).toHaveTextContent("The service on this computer isn't compatible with this version of the app. Update it:");
  expect(summary.nextElementSibling).toHaveClass("install-here");
  expect(summary.nextElementSibling).toHaveTextContent(CONNECTOR_INSTALL);
  expect(screen.getByText("This computer is unavailable: The service on this computer isn't compatible with this version of the app.")).toBeInTheDocument();
});

test("service failure display and copied diagnostics omit secret-bearing native fields", async () => {
  const secretStatus = {
    state: "service-failed", service: "launchd", installed: true, reachable: false, calls: 0, attempts: 2, limit: 3,
    core: { pid: 814, version: "0.1.0", api: 1, launch_id: "LAUNCH_SECRET_42" },
    failure: {
      key: "start.failed", step: "PAIRING_CODE_SECRET_42", message: "RAW_FAILURE_SECRET_42",
      at: "2026-10-01T10:12:00.000Z", log_tail: ["token=TOKEN_SECRET_42", "env=ENV_SECRET_42", "code=CODE_SECRET_42"],
      token: "TOKEN_SECRET_42", code: "CODE_SECRET_42", env: "ENV_SECRET_42",
    },
    token: "TOP_LEVEL_TOKEN_SECRET_42", pairing_code: "TOP_LEVEL_CODE_SECRET_42", env: { secret: "TOP_LEVEL_ENV_SECRET_42" },
  } as unknown as LocalHostStatus;
  setBridge({ restart: vi.fn(async () => undefined) });
  actions();
  const store = createRoomStore();
  act(() => store.patch({ pairings: [local], machinesReady: true, localHostAvailable: true, inApp: true, localHostStatus: secretStatus }));

  const writeText = vi.fn(async (_value: string) => {});
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    render(<RoomProvider store={store}><LocalHostBanner /><Panes /></RoomProvider>);
    expect(document.querySelector(".local-host-banner")).toBeInTheDocument();
    expect(document.querySelector(".host-status-summary")).toHaveTextContent("The Sidevoice service is unavailable: the service could not start");
    expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(2);
    expect(screen.queryByText(/PAIRING_CODE_SECRET_42|RAW_FAILURE_SECRET_42|TOKEN_SECRET_42|ENV_SECRET_42|CODE_SECRET_42|LAUNCH_SECRET_42/)).toBeNull();

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy details" })); });
    expect(writeText).toHaveBeenCalledOnce();
    const copied = writeText.mock.calls[0][0];
    const details = JSON.parse(copied) as Record<string, unknown>;
    expect(details).toMatchObject({ state: "service-failed", service: "launchd", installed: true, reachable: false,
      core: { pid: 814, version: "0.1.0", api: 1 }, attempts: 2, limit: 3,
      failure: { key: "start.failed", at: "2026-10-01T10:12:00.000Z" } });
    expect(copied).not.toMatch(/PAIRING_CODE_SECRET_42|RAW_FAILURE_SECRET_42|TOKEN_SECRET_42|ENV_SECRET_42|CODE_SECRET_42|LAUNCH_SECRET_42|TOP_LEVEL/);
    expect(copied).not.toContain("log_tail");
  } finally {
    if (previousClipboard) Object.defineProperty(navigator, "clipboard", previousClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

test("stopping the local host while calls are active asks first, and Cancel leaves it running", async () => {
  const stop = vi.fn().mockResolvedValue(undefined);
  setBridge({ stop });
  actions();
  room([local], { localHostStatus: { ...running, calls: 1 } });

  await act(async () => { screen.getByRole("button", { name: "Stop" }).click(); });
  expect(screen.getByText("Stop the service on this computer? Active calls will end.")).toBeInTheDocument();
  expect(stop).not.toHaveBeenCalled();
  await act(async () => { screen.getByRole("button", { name: "Cancel" }).click(); });
  expect(thisDevice().querySelector(".host-status-state")).toHaveTextContent("Running");
  expect(stop).not.toHaveBeenCalled();

  await act(async () => { screen.getByRole("button", { name: "Stop" }).click(); });
  await act(async () => { screen.getByRole("button", { name: "Stop" }).click(); });
  expect(stop).toHaveBeenCalledOnce();
});

test("with no active calls, Stop stops the local host without asking", async () => {
  const stop = vi.fn().mockResolvedValue(undefined);
  setBridge({ stop });
  actions();
  room([local], { localHostStatus: { ...running, calls: 0 } });
  await act(async () => {});

  await act(async () => { screen.getByRole("button", { name: "Stop" }).click(); });
  expect(screen.queryByText("Stop the service on this computer? Active calls will end.")).toBeNull();
  expect(stop).toHaveBeenCalledOnce();
});


test.each(["not-installed", "service-failed", "stopped-by-person"] as const)(
  "Devices operations remain available for a reachable local core in %s state",
  async (state) => {
    const status: LocalHostStatus = { state, reachable: true, installed: true, service: "launchd" };
    const pairingCode = vi.fn().mockResolvedValue({ code: "SV1.local", expires_in: 600, reach: "local-only" as const });
    setBridge({ state: vi.fn(async () => status), pairingCode });
    const done = actions();
    room([local], { localHostStatus: status });
    await act(async () => {});
    await waitFor(() => expect(done.localHostDevices).toHaveBeenCalledOnce());
    // Read once: nothing to retry while it worked.
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  },
);

test("Devices waits for the verified local pairing if reachability arrives first", async () => {
  const status: LocalHostStatus = { state: "stopped-by-person", reachable: true, installed: true, service: "launchd" };
  const pairingCode = vi.fn().mockResolvedValue({ code: "SV1.local", expires_in: 600, reach: "local-only" as const });
  setBridge({ state: vi.fn(async () => status), pairingCode });
  const done = actions();
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [], localHostAvailable: true, inApp: true,
    localHostStatus: status, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /></RoomProvider>);
  await act(async () => {});

  expect(done.localHostDevices).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();

  act(() => { store.patch({ pairings: [local] }); });
  await waitFor(() => expect(done.localHostDevices).toHaveBeenCalledOnce());
});

test("Devices discards the old host's rows when the local pairing identity changes", async () => {
  const pairingCode = vi.fn().mockResolvedValue({ code: "SV1.old-host", expires_in: 600, reach: "local-only" as const });
  setBridge({ pairingCode });
  const done = actions();
  done.localHostDevices.mockImplementationOnce(async () => [{ device_id: "d-old", name: "Old phone", kind: "code" }])
    .mockResolvedValue([{ device_id: "d-new", name: "New phone", kind: "code" }]);
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local], localHostAvailable: true, inApp: true,
    localHostStatus: running, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /></RoomProvider>);
  await act(async () => {});
  await waitFor(() => expect(screen.getByText("Old phone")).toBeInTheDocument());

  const replacement = paired({ fp: "fp-local-new", host: "Mac mini", local: true, urls: ["http://127.0.0.1:47212"], device_id: "d-local-new" });
  act(() => { store.patch({ pairings: [replacement] }); });
  await waitFor(() => expect(screen.getByText("New phone")).toBeInTheDocument());
  expect(screen.queryByText("Old phone")).toBeNull();
  expect(done.localHostDevices).toHaveBeenCalledTimes(2);
});

test("Devices clears cached contents on loss and refreshes them when native reachability returns", async () => {
  const status: LocalHostStatus = { state: "running", reachable: true, installed: true, service: "launchd" };
  const pairingCode = vi.fn().mockResolvedValue({ code: "SV1.initial", expires_in: 600, reach: "local-only" as const });
  setBridge({ state: vi.fn(async () => status), pairingCode });
  const done = actions();
  let loads = 0;
  done.localHostDevices.mockImplementation(async () => ++loads === 1
    ? [{ device_id: "d-before", name: "Phone", kind: "code" }]
    : [{ device_id: "d-after", name: "Tablet", kind: "code" }]);
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local], localHostAvailable: true, inApp: true,
    localHostStatus: status, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /></RoomProvider>);
  await act(async () => {});
  await waitFor(() => expect(screen.getByText("Phone")).toBeInTheDocument());
  await act(async () => { screen.getByRole("button", { name: "Revoke Phone" }).click(); });
  expect(screen.getByRole("group", { name: "Revoke Phone" })).toBeInTheDocument();

  act(() => { store.patch({ pairings: [], localHostStatus: { ...status, reachable: false } }); });
  await waitFor(() => expect(screen.queryByText("Phone")).toBeNull());
  expect(screen.queryByRole("textbox", { name: "Room address" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Revoke Phone" })).toBeNull();

  act(() => { store.patch({ pairings: [local], localHostStatus: { ...status, reachable: true, state: "service-failed" } }); });
  await waitFor(() => expect(screen.getByText("Tablet")).toBeInTheDocument());
  expect(done.localHostDevices).toHaveBeenCalledTimes(2);
});

test("an in-flight device list cannot repopulate Devices after reachability is lost", async () => {
  const status: LocalHostStatus = { state: "running", reachable: true, installed: true, service: "launchd" };
  let resolveDevices!: (value: HostDeviceView[]) => void;
  let resolveCode!: (value: LocalPairingCode) => void;
  const pairingCode = vi.fn()
    .mockImplementationOnce(() => new Promise<LocalPairingCode>((resolve) => { resolveCode = resolve; }))
    .mockResolvedValue({ code: "SV1.fresh", expires_in: 600, reach: "direct" as const });
  setBridge({ state: vi.fn(async () => status), pairingCode });
  const done = actions();
  done.localHostDevices.mockImplementationOnce(() => new Promise<HostDeviceView[]>((resolve) => { resolveDevices = resolve; }));
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local], localHostAvailable: true, inApp: true,
    localHostStatus: status, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /></RoomProvider>);
  await act(async () => {});
  await waitFor(() => expect(done.localHostDevices).toHaveBeenCalledOnce());

  act(() => { store.patch({ pairings: [], localHostStatus: { ...status, reachable: false } }); });
  await act(async () => {
    resolveDevices([{ device_id: "d-stale", name: "Stale phone", kind: "code" }]);
    await Promise.resolve();
  });
  expect(screen.queryByText("Stale phone")).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Room address" })).toBeNull();

  act(() => { store.patch({ pairings: [local], localHostStatus: status }); });
  await waitFor(() => expect(screen.getByText("No other devices are paired with this computer.")).toBeInTheDocument());
});

test("in a browser (this device can't host) it is plain Machines, Add a machine, with no This device", async () => {
  actions();
  const store = room([paired()], { machinesView: { machine: null }, machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  expect(store.getState().facts.inApp).toBeFalsy();
  const machines = document.getElementById("machines")!;
  expect(within(machines).getByRole("heading", { level: 2 })).toHaveTextContent(/^Machines$/);
  // Add, short, its whole words its name and its tooltip.
  expect([...machines.querySelectorAll(".machine-nav button")].map((button) => button.textContent)).toEqual([expect.stringMatching(/^NUC/), "Add"]);
  expect(machines.querySelector(".machine-nav-add")).toHaveAccessibleName("Add a machine");
  expect(machines.querySelector(".machine-nav-add")).toHaveAttribute("title", "Add a machine");
  expect(screen.queryByText(/remote machine/i)).toBeNull();
  expect(screen.queryByTitle(/remote machine/i)).toBeNull();
  cleanup();
  // Nothing paired: the empty page's own button says the same.
  room([]);
  expect(document.getElementById("pair-device-open")).toHaveTextContent(/^Add$/);
  expect(document.getElementById("pair-device-open")).toHaveAccessibleName("Add a machine");
  expect(document.getElementById("pair-device-open")).toHaveAttribute("title", "Add a machine");
  cleanup();
  // Not even a browser talking to a local Sidevoice: that one is a machine among the others.
  room([local, paired()], { localHostAvailable: true, inApp: false, machinesView: { machine: null } });
  expect(within(document.getElementById("machines")!).getByRole("heading", { level: 2 })).toHaveTextContent(/^Machines$/);
  expect([...document.querySelectorAll(".machine-nav button")].map((button) => button.textContent)).toEqual([expect.stringMatching(/MacBook/), expect.stringMatching(/^NUC/), "Add"]);
  expect(document.querySelector(".machine-nav-add")).toHaveAccessibleName("Add a machine");
  expect(document.getElementById("this-computer")?.querySelector(".host-detail") ?? null).not.toBeNull();
});

test("where this device hosts, Remote machines with none says Add, named Add a remote machine", () => {
  actions();
  room([local]);
  const machines = document.getElementById("machines")!;
  expect(within(machines).getByRole("heading", { level: 2 })).toHaveTextContent("Remote machines");
  for (const add of [document.getElementById("pair-device-open"), machines.querySelector(".machine-nav-add")]) {
    expect(add).toHaveTextContent(/^Add$/);
    expect(add).toHaveAccessibleName("Add a remote machine");
    expect(add).toHaveAttribute("title", "Add a remote machine");
  }
});

test("in Spanish, Add is Añadir, named with its whole words", async () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  try {
    actions();
    room([local]);
    for (const add of [document.getElementById("pair-device-open"), document.querySelector("#machines .machine-nav-add")]) {
      expect(add).toHaveTextContent(/^Añadir$/);
      expect(add).toHaveAccessibleName("Añadir una máquina remota");
      expect(add).toHaveAttribute("title", "Añadir una máquina remota");
    }
    cleanup();
    room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
    expect(document.querySelector("#machines .machine-nav-add")).toHaveTextContent(/^Añadir$/);
    expect(document.querySelector("#machines .machine-nav-add")).toHaveAccessibleName("Añadir una máquina");
    // A click on the short Add opens the pairing all the same.
    await act(async () => { (document.querySelector("#machines .machine-nav-add") as HTMLElement).click(); });
    expect(window.sidevoiceActions!.openPairing).toHaveBeenCalledTimes(1);
  } finally {
    localStorage.removeItem("sidevoice.settings");
  }
});

test("Add machine opens the explicit remote setup and pairing flow", async () => {
  const done = actions();
  room([]);
  expect(screen.getByText("This device is not paired with a machine yet.")).toBeInTheDocument();
  await act(async () => { document.getElementById("pair-device-open")!.click(); });
  expect(done.openPairing).toHaveBeenCalledOnce();
});

test("the no-machine screen offers Connect; install guidance starts only in the pairing flow", () => {
  actions();
  const store = createRoomStore();
  act(() => { store.patch({ machinesReady: true, pairings: [], localHostStatus: { state: "absent" } }); });
  render(<RoomProvider store={store}><NoMachineScreen /></RoomProvider>);
  expect(screen.getByRole("heading", { name: "No machine connected" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Connect to a machine" })).toBeInTheDocument();
  expect(screen.queryByText(/npx sidevoice@latest install/)).toBeNull();
});

test("the local warning stays away while another machine answers, and appears once none does", () => {
  actions();
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local, paired()], machineLinks: { "fp-nuc": { reach: "ok", via: "node" } }, localHostStatus: { state: "failed" } }); });
  render(<RoomProvider store={store}><LocalHostBanner /></RoomProvider>);
  expect(screen.queryByText(/This computer is unavailable/)).toBeNull();
  act(() => { store.patch({ machineLinks: { "fp-nuc": { reach: "away", via: "" } } }); });
  expect(screen.getByText(/This computer is unavailable/)).toBeInTheDocument();
});

test("a lost native pairing keeps This device's page and recovery action, with nothing to choose", async () => {
  const restart = vi.fn().mockResolvedValue(undefined);
  setBridge({ restart, state: vi.fn(async (): Promise<LocalHostStatus> => ({ state: "failed", reachable: false })) });
  actions();
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [], localHostAvailable: true, inApp: true,
    localHostStatus: { state: "failed", reachable: false, failure: { key: "start.failed" } }, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /><LocalHostBanner /></RoomProvider>);

  // Its page is This device's, never an entry among the remote machines.
  expect(thisDevice().querySelector('.host-detail[aria-label="This computer"]')).not.toBeNull();
  expect(document.querySelector(".machines-inline .machine-entry")).toBeNull();
  expect(screen.queryByRole("button", { name: "Use This computer" })).toBeNull();
  expect(screen.getByText(/This computer is unavailable/)).toBeInTheDocument();
  expect(within(thisDevice()).getByRole("heading", { name: "Sidevoice service" })).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(2);
  await act(async () => { screen.getAllByRole("button", { name: "Retry" })[0].click(); });
  expect(restart).toHaveBeenCalledOnce();
});

test("a reachable local core whose service the person stopped says Not started, as its card, and hides the warning", () => {
  actions();
  const store = createRoomStore();
  act(() => { store.patch({ pairings: [local], localHostAvailable: true, inApp: true,
    localHostStatus: { state: "stopped-by-person", reachable: true }, machinesReady: true }); });
  render(<RoomProvider store={store}><Panes /><LocalHostBanner /></RoomProvider>);
  expect(thisDevice().querySelector(".host-detail-state")).toHaveTextContent(/^Not started$/);
  expect(thisDevice().querySelector(".host-status-state")).toHaveTextContent(/^Not started$/);
  expect(screen.queryByText(/This computer is unavailable/)).toBeNull();
});


test("a remote machine's page has it all: how it is reached, its agents, its devices (others revocable, never this one), and Forget", async () => {
  // This device's name here, which the machine last heard otherwise.
  localStorage.setItem("sidevoice.deviceName", "Ana’s laptop");
  onTestFinished(() => localStorage.removeItem("sidevoice.deviceName"));
  const devices: HostDeviceView[] = [{ device_id: "d-nuc", name: "Chrome on Mac", current: true }, { device_id: "d-phone", name: "Phone", kind: "code" },
    { device_id: "d-self", name: "NUC", kind: "local" }, { device_id: "d-tablet", name: "Tablet", kind: "code" }];
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue(devices), revokeMachineDevice: vi.fn().mockResolvedValue(undefined), forgetMachine: vi.fn(), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } },
    remoteHostStatus: { "fp-nuc": { state: "connected", checkedAt: 1_700_000_000_000 } } });
  await waitFor(() => expect(screen.getByText("Phone")).toBeInTheDocument());
  expect(done.machineDevices).toHaveBeenCalledWith("fp-nuc");
  expect(screen.getByRole("heading", { name: "Paired devices" })).toBeInTheDocument();
  const rows = [...document.querySelectorAll<HTMLElement>(".host-device-row")];
  // This device's row: its name and "This device" — never revoking itself, nor forgetting the machine (the page's foot).
  expect(rows[0]).toHaveTextContent("Ana’s laptop");
  expect(within(rows[0]).getByText("This device")).toBeInTheDocument();
  expect(within(rows[0]).queryByRole("button", { name: "Forget NUC" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Revoke (Chrome on Mac|Ana’s laptop)/ })).toBeNull();
  // The machine's own Sidevoice, paired with itself, is never listed; every other device has Revoke.
  expect(rows.map((row) => row.querySelector("strong")?.textContent)).toEqual(["Ana’s laptop", "Phone", "Tablet"]);
  expect(screen.queryByRole("button", { name: "Revoke NUC" })).toBeNull();
  expect(within(rows[1]).getByRole("button", { name: "Revoke Phone" })).toBeInTheDocument();
  expect(within(rows[2]).getByRole("button", { name: "Revoke Tablet" })).toBeInTheDocument();
  // Devices are named where they are (this one in General); none is renamed here. Read once: nothing to retry.
  expect(screen.queryByRole("button", { name: /^Rename (Ana’s laptop|Phone)/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Revoke Phone" }));
  const confirm = screen.getByRole("group", { name: "Revoke Phone" });
  await act(async () => { fireEvent.click(within(confirm).getByRole("button", { name: "Revoke Phone" })); });
  expect(done.revokeMachineDevice).toHaveBeenCalledWith("fp-nuc", "d-phone");
  // Pairing goes from a device to the machine, never from here.
  expect(screen.queryByRole("button", { name: "Pair another device" })).toBeNull();
  // Its Sidevoice service's card is to read: it is run there.
  expect(screen.getByRole("heading", { name: "Sidevoice service" }).closest(".host-status-card")).toHaveAttribute("data-remote");
  expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Forget NUC" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, forget" }));
  expect(done.forgetMachine).toHaveBeenCalledWith("fp-nuc");
});

test("this computer's page never lists its own Sidevoice: alone, no other devices are paired; the others, each revocable", async () => {
  const done = actions();
  done.localHostDevices.mockResolvedValueOnce([{ device_id: "d-local", name: "MacBook", kind: "local" }])
    .mockResolvedValue([{ device_id: "d-local", name: "MacBook", kind: "local" }, { device_id: "d-phone", name: "Phone", kind: "code" }]);
  const store = room([local]);
  await waitFor(() => expect(screen.getByText("No other devices are paired with this computer.")).toBeInTheDocument());
  expect(document.querySelectorAll(".host-device-row")).toHaveLength(0);
  // Another device pairs with it: listed, and revocable; this computer still not.
  act(() => { store.patch({ pairings: [paired({ ...local, fp: "fp-local-2" })] }); });
  await waitFor(() => expect(screen.getByText("Phone")).toBeInTheDocument());
  expect([...document.querySelectorAll(".host-device-row strong")].map((name) => name.textContent)).toEqual(["Phone"]);
  expect(screen.getByRole("button", { name: "Revoke Phone" })).toBeInTheDocument();
  expect(screen.queryByText("No other devices are paired with this computer.")).toBeNull();
});

test("a devices list that couldn't be read offers Retry, which reads it again", async () => {
  const devices: HostDeviceView[] = [{ device_id: "d-nuc", name: "Chrome on Mac", current: true }, { device_id: "d-phone", name: "Phone", kind: "code" }];
  const machineDevices = vi.fn().mockRejectedValueOnce(new Error("unreachable")).mockResolvedValue(devices);
  const done = { ...actions(), machineDevices, loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  const retry = await screen.findByRole("button", { name: "Retry" });
  await act(async () => { fireEvent.click(retry); });
  await waitFor(() => expect(screen.getByText("Phone")).toBeInTheDocument());
  expect(machineDevices).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  expect(within(document.querySelector(".host-device-row") as HTMLElement).queryByRole("button", { name: "Forget NUC" })).toBeNull();
});

test("the remote machines are entries under Remote machines, Add a remote machine last; an entry shows its machine's whole page", async () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  const other = paired({ fp: "fp-other", host: "Other PC" });
  const store = room([local, paired(), other], { machinesView: { machine: null }, machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-other": { reach: "ok", via: "node" } } });
  let machines = document.getElementById("machines")!;
  const nav = machines.querySelector(".machines-inline .machine-nav")!;
  expect(within(machines).getByRole("heading", { level: 2 })).toHaveTextContent("Remote machines");
  expect([...nav.querySelectorAll("button")].map((button) => button.textContent)).toEqual([expect.stringMatching(/^NUC/), expect.stringMatching(/^Other PC/), "Add"]);
  expect(nav.querySelector(".machine-nav-add")).toHaveAccessibleName("Add a remote machine");
  expect(entry("NUC")).toHaveAccessibleName("NUC, Online");
  // Each a server, as Remote machines' own icon is: in its entry and in its page's header.
  expect(entry("NUC").querySelector("svg")).toHaveClass("lucide-server");
  // Remote machines alone is their overview, no machine's page; this computer's page is This device's.
  // Each card is the Sidevoice service: the remote machine's, to read, on its page; this computer's, with its controls, here.
  expect(machines.querySelector(".host-status-card")).toBeNull();
  expect(entry("NUC")).not.toHaveAttribute("aria-current");
  expect(within(thisDevice()).getByRole("heading", { name: "Sidevoice service" }).closest(".host-status-card")).not.toHaveAttribute("data-remote");
  await act(async () => { entry("Other PC").click(); });
  expect(store.getState().facts.machinesView.machine).toBe("fp-other");
  // Its page replaces the overview in the pane.
  machines = document.getElementById("machines")!;
  // Every machine's page has its Sidevoice service's card: another machine's, to read.
  const page = (name: string) => within(machines).queryByRole("region", { name });
  expect(page("NUC")).toBeNull();
  expect(within(page("Other PC")!).getByRole("heading", { name: "Sidevoice service" }).closest(".host-status-card")).toHaveAttribute("data-remote");
  await act(async () => { entry("NUC").click(); });
  expect(within(page("NUC")!).getByRole("heading", { name: "Sidevoice service" }).closest(".host-status-card")).toHaveAttribute("data-remote");
  expect(machines.querySelector('.host-detail[aria-label="NUC"] .machine-icon svg')).toHaveClass("lucide-server");
  expect(within(machines).getByRole("heading", { name: "Paired devices" })).toBeInTheDocument();
  expect(entry("NUC")).toHaveAttribute("aria-current", "page");
});

/* Remote machines is a page of its own (sidevoice-web#593): the machines as rows, the same rows as Settings › Updates'; a
 * machine's page shows that machine and nothing about the section. */
/** The overview's rows: each machine's name, its version line and its badge. */
const overviewRows = () => [...document.querySelectorAll<HTMLElement>("#machines [data-machine-row]")].map((row) => [
  row.querySelector(".svc-link-name")?.textContent, row.querySelector(".ui-row-description")?.textContent ?? null, row.querySelector(".ui-badge")?.textContent ?? null]);

test("Remote machines opens its overview: each machine a row — name, version, where it stands — and Add a remote machine; no machine's page, no card", async () => {
  onTestFinished(() => localStorage.removeItem("sidevoice.service-last-seen"));
  localStorage.setItem("sidevoice.service-last-seen", JSON.stringify({ "fp-away": "0.20.9" }));
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  const lab = paired({ fp: "fp-lab", host: "Lab box" }), away = paired({ fp: "fp-away", host: "Attic" });
  const store = room([local, paired(), lab, away], { machinesView: { machine: null }, machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-lab": { reach: "ok", via: "node" }, "fp-away": { reach: "offline", via: "" } },
    remoteHostStatus: { "fp-nuc": { state: "connected", checkedAt: 1, version: "0.21.4" }, "fp-lab": { state: "connected", checkedAt: 1, version: "0.20.2" } } });
  const section = document.getElementById("machines")!;
  expect(within(section).getByRole("heading", { level: 2 })).toHaveTextContent(/^Remote machines$/);
  expect(section.querySelector(".ui-section-description")).toHaveTextContent("The computers where your agents run.");
  // This computer is This device's, not a row here.
  expect(overviewRows()).toEqual([["NUC", "Version 0.21.4", "Up to date"], ["Lab box", "Version 0.20.2", "Out of date"], ["Attic", "Version 0.20.9", "Offline"]]);
  // A button, whole row: its name says its machine, its version, where it stands, and — connected — that it is online.
  expect(within(section).getByRole("button", { name: /^NUC ?, Online Version 0\.21\.4 Up to date$/ })).toBeInTheDocument();
  expect(within(section).getByRole("button", { name: /^Attic Version 0\.20\.9 Offline$/ })).toBeInTheDocument();
  // The green dot on a connected machine's icon, nothing on one that does not answer.
  expect(section.querySelector('[data-machine="fp-nuc"] .state-on-icon-dot')).not.toBeNull();
  expect(section.querySelector('[data-machine="fp-away"] .state-on-icon-dot')).toBeNull();
  // No machine's page, no card, no notice: the rows only; and Add a remote machine after them.
  expect(section.querySelector(".host-detail, .host-status-card, .ui-alert")).toBeNull();
  const add = section.querySelector<HTMLElement>(".machines-add button")!;
  expect(add).toHaveAccessibleName("Add a remote machine");
  await act(async () => { add.click(); });
  expect(done.openPairing).toHaveBeenCalledTimes(1);
  // Each machine is asked for its version, once connected.
  expect(done.loadMachineInfo.mock.calls.map(([fp]) => fp).sort()).toEqual(["fp-lab", "fp-nuc"]);
  // The row opens the machine's page, in the pane: Remote machines (in the nav) is the way back.
  await act(async () => { section.querySelector<HTMLElement>("[data-machine-row=fp-lab]")!.click(); });
  expect(store.getState().facts.machinesView.machine).toBe("fp-lab");
  expect(document.querySelector("#machines .host-detail")).toHaveAttribute("aria-label", "Lab box");
  expect(entry("Lab box")).toHaveAttribute("aria-current", "page");
  act(() => { store.patch({ machinesView: { machine: null } }); });
  expect(overviewRows()).toHaveLength(3);
  expect(entry("Lab box")).not.toHaveAttribute("aria-current");
});

test("a machine's page has no section above it — no Remote machines, no 'The computers where your agents run' — only that machine, its name the page's heading", async () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([local, paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  const section = document.getElementById("machines")!;
  expect(section.querySelector(".ui-section-head, .ui-section-title, .ui-section-description")).toBeNull();
  expect(within(section).queryByText("Remote machines")).toBeNull();
  expect(within(section).queryByText(/The computers where your agents run/)).toBeNull();
  expect(within(section).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["NUC"]);
  // That machine: its state, its card, its agents, its devices, Forget.
  expect(within(section).getByRole("region", { name: "NUC" })).toBeInTheDocument();
  expect(within(section).getByRole("heading", { name: "Sidevoice service" })).toBeInTheDocument();
  expect(within(section).getByRole("heading", { name: "Paired devices" })).toBeInTheDocument();
  expect(within(section).getByRole("button", { name: "Forget NUC" })).toBeInTheDocument();
});

test("a machine forgotten from its page leaves the overview, not the page of another; focus, which went with its Forget, is on the overview's first row", async () => {
  const forget = vi.fn();
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn(), forgetMachine: forget };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  const lab = paired({ fp: "fp-lab", host: "Lab box" });
  const store = room([paired(), lab], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-lab": { reach: "ok", via: "node" } } });
  expect(document.querySelector('#machines .host-detail')).toHaveAttribute("aria-label", "NUC");
  within(forgetFoot()!).getByRole("button", { name: "Forget NUC" }).focus();
  act(() => { store.patch({ pairings: [lab] }); });
  // NUC is gone: no page for it, so the overview, with the one left, and nothing of NUC selected any more.
  expect(document.querySelector("#machines .host-detail")).toBeNull();
  expect(overviewRows()).toEqual([["Lab box", null, null]]);
  expect(store.getState().facts.machinesView.machine).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(document.querySelector("#machines [data-machine-row=fp-lab]")));
});

test("a machine that goes while focus is elsewhere does not take it; with no machine left, focus is on Add a machine", async () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  const lab = paired({ fp: "fp-lab", host: "Lab box" });
  const store = room([paired(), lab], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-lab": { reach: "ok", via: "node" } } });
  const elsewhere = document.createElement("button");
  document.body.append(elsewhere);
  elsewhere.focus();
  act(() => { store.patch({ pairings: [lab] }); });
  await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(null))); });
  expect(document.activeElement).toBe(elsewhere);
  elsewhere.remove();
  // The last one goes from its own page: the empty overview's Add.
  act(() => { store.patch({ machinesView: { machine: "fp-lab" } }); });
  within(forgetFoot()!).getByRole("button", { name: "Forget Lab box" }).focus();
  act(() => { store.patch({ pairings: [] }); });
  await waitFor(() => expect(document.activeElement).toBe(document.getElementById("pair-device-open")));
});

test("this computer, listed among the machines where it has no section of its own, is This device's row there too: its icon, its version as the app says it stands", async () => {
  buildBridge(undefined, { update: "available" });
  actions();
  room([local, paired()], { localHostAvailable: true, inApp: false, machinesView: { machine: null }, localHostStatus: { ...running, product_version: "0.21.1" },
    machineLinks: { "fp-nuc": { reach: "ok", via: "node" } }, remoteHostStatus: { "fp-nuc": { state: "connected", checkedAt: 1, version: "0.21.4" } } });
  await waitFor(() => expect(overviewRows()).toEqual([["MacBook", "Version 0.21.1", "Out of date"], ["NUC", "Version 0.21.4", "Up to date"]]));
  expect(document.querySelector("#machines [data-machine-row=local] svg")).toHaveClass("lucide-laptop");
  expect(document.querySelector("#machines [data-machine-row=fp-nuc] svg")).toHaveClass("lucide-server");
});

test("asked for a machine's agents, Machines shows that machine once, without feeding the store back into itself", () => {
  actions();
  const store = room([local, paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  const patch = vi.spyOn(store, "patch");
  act(() => store.patch({ settingsAgentRequest: { fp: "fp-nuc", id: 7 } }));
  expect(entry("NUC")).toHaveAttribute("aria-current", "page");
  // The request, then the machine chosen; nothing after.
  expect(patch.mock.calls.length).toBeLessThanOrEqual(2);
  act(() => store.patch({ pairingNote: "x" } as never));
  expect(patch.mock.calls.length).toBeLessThanOrEqual(3);
});

test("this computer is not among the remote machines; stopped, its card says Not started and offers Start, and nothing of sign-in", async () => {
  setBridge({ start: vi.fn(async () => running) });
  actions();
  const stopped: LocalHostStatus = { ...running, state: "stopped-by-person", reachable: false, installed: false, service: "none" };
  room([local, paired()], { localHostStatus: stopped });
  expect(entry("MacBook")).toBeNull();
  expect(entry("NUC")).not.toHaveTextContent("This computer");
  expect(within(thisDevice()).getByRole("button", { name: "Start" })).toBeInTheDocument();
  // Its state's word alone says it: no sentence repeats it, and whether it starts at sign-in is its switch's.
  expect(thisDevice().querySelector(".host-status-state")).toHaveTextContent(/^Not started$/);
  expect(thisDevice().querySelector(".host-status-summary")).toBeNull();
  expect(within(thisDevice()).queryByText(/sign in/)).toBeNull();
});


test("a machine paired without encryption shows exactly what the same machine paired with it shows: its entry, its page", async () => {
  // The same machine, paired over https or — as the person agreed when pairing — over plain http on a private network.
  const lab = { fp: "fp-lab", host: "Lab box" };
  const encrypted = paired({ ...lab, urls: ["https://lab.example", "http://192.168.1.20:8768"] });
  const unencrypted = paired({ ...lab, insecure: true, urls: ["http://192.168.1.20:8768"] });
  // What the person meets under Machines, with Lab box's page open; React's own ids are counted afresh each render.
  const shown = async (pairing: PairingSummary) => {
    actions();
    room([pairing, paired()], { remoteHostStatus: { "fp-lab": { state: "connected", checkedAt: 1_700_000_000_000 } },
      machineLinks: { "fp-lab": { reach: "ok", via: "node" }, "fp-nuc": { reach: "ok", via: "node" } } });
    await act(async () => { entry("Lab box").click(); });
    expect(screen.getByRole("region", { name: "Lab box" })).toBeInTheDocument();
    const html = document.getElementById("machines")!.outerHTML.replace(/«r[0-9a-z]+»|:r[0-9a-z]+:|_r_[0-9a-z]+_/g, "«id»");
    cleanup();
    return html;
  };
  const plain = await shown(unencrypted);
  expect(plain).toBe(await shown(encrypted));
  // And nothing in it speaks of encryption: no words, no open lock, no (i) about the connection.
  expect(plain).not.toMatch(/encrypt|lucide-lock|insecure|About this connection/i);
  expect(plain).toContain("Lab box, Online");
});

test("a machine's page says the port its Core listens on, as its pairing advertises it, and nothing when no address carries one", async () => {
  actions();
  const lab = paired({ fp: "fp-lab", host: "Lab box", urls: ["https://lab.example", "http://192.168.1.20:9000"] });
  room([lab, paired()], { remoteHostStatus: { "fp-lab": { state: "connected", checkedAt: 1_700_000_000_000 } },
    machineLinks: { "fp-lab": { reach: "ok", via: "node" }, "fp-nuc": { reach: "ok", via: "node" } } });
  await act(async () => { entry("Lab box").click(); });
  expect(cardFacts(screen.getByRole("region", { name: "Lab box" }))).toEqual([["Port", "9000", null]]);
  await act(async () => { entry("NUC").click(); });
  expect(cardFacts(screen.getByRole("region", { name: "NUC" }))).toEqual([]);
});

/** The devices list on a remote machine's page, and the action at that page's foot. */
const devicesPanel = () => document.querySelector<HTMLElement>("#machines .host-devices-panel")!;
const forgetFoot = () => document.querySelector<HTMLElement>("#machines .host-forget");

test("forgetting a machine is never in its devices list, online or offline: it is the page's foot", async () => {
  const devices: HostDeviceView[] = [{ device_id: "d-nuc", name: "Chrome on Mac", current: true }, { device_id: "d-phone", name: "Phone", kind: "code" }];
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue(devices), forgetMachine: vi.fn(), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  // Online: this device's row is there, "This device", with no Forget.
  room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  await waitFor(() => expect(screen.getByText("Phone")).toBeInTheDocument());
  expect(within(devicesPanel()).getByText("This device")).toBeInTheDocument();
  expect(within(devicesPanel()).queryByRole("button", { name: /Forget/ })).toBeNull();
  expect(within(forgetFoot()!).getByRole("button", { name: "Forget NUC" })).toBeInTheDocument();
  // After the devices: the page's last section.
  expect(document.querySelector('#machines .host-detail[aria-label="NUC"]')!.lastElementChild).toBe(forgetFoot());
  cleanup();
  // Offline: the list can't be read, and still offers no Forget of its own.
  room([paired()], { machineLinks: { "fp-nuc": { reach: "away", via: "" } } });
  expect(within(devicesPanel()).queryByRole("button", { name: /Forget/ })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Forget NUC" })).toHaveLength(1);
  expect(within(forgetFoot()!).getByRole("button", { name: "Forget NUC" })).toBeInTheDocument();
});

test("only a remote machine's page has Forget at its foot; this device's page never does", () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), forgetMachine: vi.fn(), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([local, paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  expect(thisDevice().querySelector(".host-forget")).toBeNull();
  expect(within(thisDevice()).queryByRole("button", { name: /^Forget/ })).toBeNull();
  expect(forgetFoot()).not.toBeNull();
  expect(screen.getAllByRole("button", { name: /^Forget/ }).map((button) => button.textContent)).toEqual(["Forget NUC"]);
});

test("Forget at a machine's foot is a danger button that asks first: the hint, then the online line; Yes forgets it", () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), forgetMachine: vi.fn(), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } },
    remoteHostStatus: { "fp-nuc": { state: "connected", checkedAt: 1_700_000_000_000 } } });
  const open = within(forgetFoot()!).getByRole("button", { name: "Forget NUC" });
  expect(open).toHaveClass("ui-button--danger");
  fireEvent.click(open);
  const confirm = within(forgetFoot()!).getByRole("group", { name: "Forget NUC" });
  expect([...confirm.querySelectorAll("p")].map((line) => line.textContent)).toEqual([
    "Unpairs this device from NUC: its conversations and calls stop here until you pair it again with a new code.",
    "Forget this machine? You will need a new code to use it again."]);
  expect(within(confirm).getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(done.forgetMachine).not.toHaveBeenCalled();
  fireEvent.click(within(confirm).getByRole("button", { name: "Yes, forget" }));
  expect(done.forgetMachine).toHaveBeenCalledExactlyOnceWith("fp-nuc");
});

test("Forget asked of a machine that doesn't answer says it will be told when it's back; Yes still forgets it", () => {
  const done = { ...actions(), machineDevices: vi.fn(), forgetMachine: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "away", via: "" } } });
  fireEvent.click(within(forgetFoot()!).getByRole("button", { name: "Forget NUC" }));
  const confirm = within(forgetFoot()!).getByRole("group", { name: "Forget NUC" });
  expect([...confirm.querySelectorAll("p")].map((line) => line.textContent)).toEqual([
    "Unpairs this device from NUC: its conversations and calls stop here until you pair it again with a new code.",
    "Forget this machine? You will need a new code to use it again. NUC is offline: it will be told when it’s back."]);
  fireEvent.click(within(confirm).getByRole("button", { name: "Yes, forget" }));
  expect(done.forgetMachine).toHaveBeenCalledExactlyOnceWith("fp-nuc");
  expect(done.machineDevices).not.toHaveBeenCalled();
});

test("Cancel closes Forget's question without forgetting, and the focus goes back to Forget", async () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), forgetMachine: vi.fn(), loadHostAgents: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  room([paired()], { machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } });
  fireEvent.click(within(forgetFoot()!).getByRole("button", { name: "Forget NUC" }));
  fireEvent.click(within(forgetFoot()!).getByRole("button", { name: "Cancel" }));
  expect(within(forgetFoot()!).queryByRole("group")).toBeNull();
  await waitFor(() => expect(within(forgetFoot()!).getByRole("button", { name: "Forget NUC" })).toHaveFocus());
  expect(done.forgetMachine).not.toHaveBeenCalled();
});

/** The facts a service card says under its title: each one's name, its value and its badge. */
function cardFacts(root: ParentNode) {
  return [...root.querySelectorAll(".host-status-card .svc-strip > div")].map((fact) => [fact.querySelector("dt")?.textContent, fact.querySelector(".svc-number")?.textContent, fact.querySelector(".ui-badge")?.textContent ?? null]);
}
const cardOf = (root: ParentNode = document) => root.querySelector<HTMLElement>(".host-status-card")!;
/** This device's app, with its build (sidevoice-desktop #56), and this computer's service as the bridge reports it. */
function buildBridge(build: Record<string, unknown> | undefined, report: Partial<LocalHostVersion> | null = { update: "current" }) {
  const version: LocalHostVersion = { bridge: 3, bundled: { minor: "0.21" }, installed: null, core_api: 2, update: "current", latest: null, progress: null, ...report };
  setBridge({ restart: vi.fn(), stop: vi.fn(), ...(report ? { version: vi.fn(async () => version), update: vi.fn().mockResolvedValue(running) } : {}) });
  const desktop = (window as unknown as { __sidevoiceHost: { host: Record<string, unknown> } }).__sidevoiceHost;
  desktop.host.build = build;
  actions();
}

/* The service card (sidevoice-desktop#67): the same on This device and on a remote machine — its state at the top right,
 * Version with a badge on the left, Port at the right edge — with the app's own version a row of its own above it, on
 * This device only. */
test("This device's page: the app's own row — its icon, its name, its version — above the service card, whose version is the service's: with where it stands and its port", async () => {
  buildBridge({ channel: "release", version: "0.4.0" });
  // The port is the service's own, from its core: this computer's pairing says another (the app's proxy, new each launch).
  room([local], { localHostStatus: { ...running, product_version: "0.8.1", core: { ...running.core, port: 10829 } } });
  await waitFor(() => expect(cardFacts(thisDevice())).toEqual([["Version", "0.8.1", "Up to date"], ["Port", "10829", null]]));
  const row = thisDevice().querySelector(".svc-app-row")!;
  expect(row.querySelector("img.svc-app-icon")).not.toBeNull();
  expect(row.querySelector(".ui-row-label")).toHaveTextContent(/^Sidevoice app$/);
  expect(row.querySelector(".ui-row-description")).toHaveTextContent(/^Version 0\.4\.0$/);
  // The app's version is never the card's; the row comes first.
  expect(cardOf(thisDevice())).not.toHaveTextContent("0.4.0");
  expect(row.compareDocumentPosition(cardOf(thisDevice())) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // The card keeps its state at the right and its controls.
  expect(cardOf(thisDevice()).querySelector(".host-status-head .host-status-state")).toHaveTextContent("Running");
  expect(within(cardOf(thisDevice())).getByRole("button", { name: "Restart" })).toBeInTheDocument();
  // One state of the app's own: no row where the host says no build (a browser's page of a local Sidevoice).
  cleanup();
  buildBridge(undefined);
  room([local], { localHostStatus: { ...running, product_version: "0.8.1" } });
  expect(thisDevice().querySelector(".svc-app-row")).toBeNull();
});

test("This device's port is the service's own, from its core: never the proxy's in the pairing's address; none said, none shown (sidevoice-connector#351)", async () => {
  buildBridge({ channel: "release", version: "0.4.0" });
  const store = room([local], { localHostStatus: { ...running, product_version: "0.8.1" } });
  await act(async () => {});
  // The pairing's one address is the app's proxy, on a port new at each launch: not the service's.
  expect(local.urls).toEqual(["http://127.0.0.1:45781"]);
  expect(cardFacts(thisDevice())).toEqual([["Version", "0.8.1", "Up to date"]]);
  expect(thisDevice()).not.toHaveTextContent("45781");
  act(() => { store.patch({ localHostStatus: { ...running, product_version: "0.8.1", core: { ...running.core, port: 10829 } } }); });
  expect(cardFacts(thisDevice())).toEqual([["Version", "0.8.1", "Up to date"], ["Port", "10829", null]]);
  // Not a port: not shown.
  for (const port of [0, 70000, -1, 1.5, "10829", null]) {
    act(() => { store.patch({ localHostStatus: { ...running, product_version: "0.8.1", core: { ...running.core, port: port as never } } }); });
    expect(cardFacts(thisDevice()).map(([name]) => name)).toEqual(["Version"]);
  }
});

test("This device's version is the one the app reports with where it stands (version().installed), else the status's own", async () => {
  buildBridge({ channel: "release", version: "0.4.0" }, { update: "current", installed: { version: "0.21.2" } });
  const store = room([local], { localHostStatus: { ...running, product_version: "0.21.1" } });
  await waitFor(() => expect(cardFacts(thisDevice())[0]).toEqual(["Version", "0.21.2", "Up to date"]));
  // What is not a version is not used.
  cleanup();
  buildBridge({ channel: "release", version: "0.4.0" }, { update: "current", installed: { version: "latest" } });
  room([local], { localHostStatus: { ...running, product_version: "0.21.1" } });
  await waitFor(() => expect(cardFacts(thisDevice())[0]).toEqual(["Version", "0.21.1", "Up to date"]));
  expect(store).toBeDefined();
});

test.each([
  [{ update: "available" }, "Out of date"], [{ update: "waiting-call" }, "After the call"], [{ update: "newer-installed" }, "Newer"], [{ update: "updating", progress: 0.4 }, "Updating…"],
] as const)("This device's card says what the app reports of its service: %j, the badge %s", async (report, badge) => {
  buildBridge({ channel: "release", version: "0.4.0" }, report);
  room([local], { localHostStatus: { ...running, product_version: "0.21.1" } });
  await waitFor(() => expect(cardFacts(thisDevice())[0]).toEqual(["Version", "0.21.1", badge]));
  const bar = cardOf(thisDevice()).querySelector("[role=progressbar]");
  if (report.update === "updating") {
    // The bar moves with what the app says; none otherwise. It is the card's, under the facts.
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    expect(bar).toHaveAccessibleName("Updating…");
  } else expect(bar).toBeNull();
  // Out of date here is updated by the app itself, in the background: no notice, no command, no Update button. (Newer
  // than the pinned minor is warned about, below.)
  if (report.update !== "newer-installed") expect(cardOf(thisDevice()).querySelector(".ui-alert, .ui-snippet")).toBeNull();
  expect(within(cardOf(thisDevice())).queryByRole("button", { name: /^Update/ })).toBeNull();
});

test("a service newer than the minor the app pins is warned about, once closed (×) it stays closed for that version, and its badge stays", async () => {
  onTestFinished(() => localStorage.removeItem("sidevoice.service-notice-dismissed"));
  buildBridge({ channel: "release", version: "0.4.0" }, { update: "newer-installed" });
  const store = room([local], { localHostStatus: { ...running, product_version: "0.22.0" } });
  const alert = await waitFor(() => { const found = cardOf(thisDevice()).querySelector<HTMLElement>(".ui-alert"); expect(found).not.toBeNull(); return found!; });
  expect(alert).toHaveTextContent("Newer than the supported version");
  expect(alert).toHaveTextContent("This app works with Sidevoice 0.21.x. Version 0.22.0 may misbehave.");
  // The command is for a machine that is run elsewhere: this one is never told to install anything.
  expect(alert.querySelector(".ui-snippet")).toBeNull();
  // The × says which notice it closes; closed, focus is on the card's title rather than lost with it.
  const close = within(alert).getByRole("button", { name: "Close Newer than the supported version" });
  close.focus();
  await act(async () => { fireEvent.click(close); });
  expect(cardOf(thisDevice()).querySelector(".ui-alert")).toBeNull();
  expect(document.activeElement).toBe(cardOf(thisDevice()).querySelector("h4"));
  expect(cardFacts(thisDevice())[0]).toEqual(["Version", "0.22.0", "Newer"]);
  expect(JSON.parse(localStorage.getItem("sidevoice.service-notice-dismissed")!)).toEqual(["local:0.22.0"]);
  // A newer one again: warned again.
  act(() => { store.patch({ localHostStatus: { ...running, product_version: "0.22.1" } }); });
  await waitFor(() => expect(cardOf(thisDevice()).querySelector(".ui-alert")).toHaveTextContent("Version 0.22.1 may misbehave."));
});

test("no version() on the bridge (a browser, an older app): the card says the version with no badge, no bar and no notice", async () => {
  buildBridge({ channel: "release", version: "0.4.0" }, null);
  room([local], { localHostStatus: { ...running, product_version: "0.22.0", core: { ...running.core, port: 10829 } } });
  await act(async () => {});
  expect(cardFacts(thisDevice())).toEqual([["Version", "0.22.0", null], ["Port", "10829", null]]);
  expect(cardOf(thisDevice()).querySelector(".ui-alert, [role=progressbar]")).toBeNull();
});

test("a core whose API this app cannot use is said on the card, as it was in Updates", async () => {
  buildBridge({ channel: "release", version: "0.4.0" }, { update: "incompatible", core_api: 9 });
  room([local], { localHostStatus: { ...running, product_version: "0.21.1" } });
  expect(await within(cardOf(thisDevice())).findByText("This machine reports core API 9, which this app cannot use.")).toBeInTheDocument();
  expect(cardFacts(thisDevice())[0]).toEqual(["Version", "0.21.1", null]);
});

/** A remote machine's page, with its service as it says it. */
async function remotePage(version: string | null | undefined, extra: Record<string, unknown> = {}, pairing: PairingSummary = paired({ urls: ["https://nuc.example", "http://192.168.1.20:9000"] })) {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  const store = room([pairing], { remoteHostStatus: version === undefined ? {} : { [pairing.fp]: { state: "connected", checkedAt: 1, version } },
    machineLinks: { [pairing.fp]: { reach: "ok", via: "node" } }, ...extra });
  await act(async () => { entry(pairing.host!).click(); });
  return { store, card: cardOf(screen.getByRole("region", { name: pairing.host! })) };
}

test("a remote machine's card is the same card, to read: Running at the right, its version with where it stands against the pinned minor, its port", async () => {
  const { card } = await remotePage("0.21.3");
  expect(cardFacts(card.parentElement!)).toEqual([["Version", "0.21.3", "Up to date"], ["Port", "9000", null]]);
  expect(card.querySelector(".host-status-head h4")).toHaveTextContent("Sidevoice service");
  expect(card.querySelector(".host-status-head .host-status-state")).toHaveTextContent("Running");
  // To read: no controls, no switch, no notice, no bar; it is run there.
  expect(card.querySelector("button, .ui-switch, .ui-alert, [role=progressbar]")).toBeNull();
  // Its page is not This device's: no app row.
  expect(document.querySelector(".svc-app-row")).toBeNull();
});

test("a remote machine out of date: the notice, in the permissions notice's alert, says what to do with the command to copy inside — not to be closed", async () => {
  const { card } = await remotePage("0.20.2");
  expect(cardFacts(card.parentElement!)[0]).toEqual(["Version", "0.20.2", "Out of date"]);
  const alert = card.querySelector<HTMLElement>(".ui-alert")!;
  expect(alert).toHaveAttribute("data-tone", "warning");
  expect(alert).toHaveTextContent("Sidevoice 0.20.2 is out of date");
  expect(alert).toHaveTextContent("This app works with 0.21.x. Update it on NUC:");
  expect(alert.querySelector(".ui-snippet-text")).toHaveTextContent("npx sidevoice@0.21 install");
  expect(within(alert).getByRole("button", { name: "Copy the command for NUC" })).toBeInTheDocument();
  expect(within(alert).queryByRole("button", { name: /^Close/ })).toBeNull();
});

test("a remote machine newer than the app supports: the notice says it may misbehave and can be closed, kept closed for that machine and version; the badge stays", async () => {
  onTestFinished(() => localStorage.removeItem("sidevoice.service-notice-dismissed"));
  const { card, store } = await remotePage("0.22.0");
  const alert = card.querySelector<HTMLElement>(".ui-alert")!;
  expect(cardFacts(card.parentElement!)[0]).toEqual(["Version", "0.22.0", "Newer"]);
  expect(alert).toHaveTextContent("Sidevoice 0.22.0 is newer than this app supports");
  expect(alert).toHaveTextContent("It may misbehave. Update this app, or install 0.21.x on NUC.");
  expect(alert.querySelector(".ui-snippet")).toBeNull();
  const close = within(alert).getByRole("button", { name: "Close Sidevoice 0.22.0 is newer than this app supports" });
  close.focus();
  await act(async () => { fireEvent.click(close); });
  expect(card.querySelector(".ui-alert")).toBeNull();
  expect(document.activeElement).toBe(card.querySelector("h4"));
  expect(cardFacts(card.parentElement!)[0]).toEqual(["Version", "0.22.0", "Newer"]);
  expect(JSON.parse(localStorage.getItem("sidevoice.service-notice-dismissed")!)).toEqual(["fp-nuc:0.22.0"]);
  // Another version of it, or another machine: not closed.
  act(() => { store.patch({ remoteHostStatus: { "fp-nuc": { state: "connected", checkedAt: 2, version: "0.23.0" } } } as never); });
  await waitFor(() => expect(card.querySelector(".ui-alert")).toHaveTextContent("Sidevoice 0.23.0 is newer"));
});

test("a remote machine that does not answer: the same card, Offline at the right, what was last seen of it — its version, its port — and nothing else", async () => {
  onTestFinished(() => localStorage.removeItem("sidevoice.service-last-seen"));
  localStorage.setItem("sidevoice.service-last-seen", JSON.stringify({ "fp-nuc": "0.20.9" }));
  actions();
  window.sidevoiceActions = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() } as unknown as typeof window.sidevoiceActions;
  room([paired({ urls: ["http://192.168.1.20:9000"] })], { machineLinks: { "fp-nuc": { reach: "offline", via: "" } } });
  await act(async () => { entry("NUC").click(); });
  const card = cardOf(screen.getByRole("region", { name: "NUC" }));
  expect(card.querySelector(".host-status-head .host-status-state")).toHaveTextContent("Offline");
  // The version it was last seen at, with no badge: nothing is known of where it stands now; no notice, to nobody's use.
  expect(cardFacts(card.parentElement!)).toEqual([["Version", "0.20.9", null], ["Port", "9000", null]]);
  expect(card.querySelector(".ui-alert")).toBeNull();
  expect(card).not.toHaveAttribute("data-tone", "positive");
  // A machine never seen: its port alone.
  cleanup();
  localStorage.removeItem("sidevoice.service-last-seen");
  actions();
  window.sidevoiceActions = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]), loadHostAgents: vi.fn(), loadMachineInfo: vi.fn() } as unknown as typeof window.sidevoiceActions;
  room([paired({ urls: ["http://192.168.1.20:9000"] })], { machineLinks: { "fp-nuc": { reach: "offline", via: "" } } });
  await act(async () => { entry("NUC").click(); });
  expect(cardFacts(screen.getByRole("region", { name: "NUC" }).parentElement!)).toEqual([["Port", "9000", null]]);
});

test("a machine not yet heard from (its version unknown) says its port alone: no badge, no notice; it is asked for its version once connected", async () => {
  const { card } = await remotePage(undefined);
  expect(cardFacts(card.parentElement!)).toEqual([["Port", "9000", null]]);
  expect(card.querySelector(".ui-alert")).toBeNull();
  expect(window.sidevoiceActions!.loadMachineInfo).toHaveBeenCalledWith("fp-nuc");
});

test("a connected machine that says no version shows the last one seen, with its badge judged for that version, on its page and in its row alike", async () => {
  onTestFinished(() => localStorage.removeItem("sidevoice.service-last-seen"));
  for (const [seen, badge, alert] of [["0.21.0", "Up to date", false], ["0.20.9", "Out of date", true]] as const) {
    localStorage.setItem("sidevoice.service-last-seen", JSON.stringify({ "fp-nuc": seen }));
    const { card, store } = await remotePage(undefined);
    expect(cardFacts(card.parentElement!)).toEqual([["Version", seen, badge], ["Port", "9000", null]]);
    expect(card.querySelector(".ui-alert") !== null).toBe(alert);
    act(() => { store.patch({ machinesView: { machine: null } }); });
    expect(overviewRows()).toEqual([["NUC", "Version " + seen, badge]]);
    cleanup();
  }
});

test("This device's title follows a rename made while the page is mounted", async () => {
  actions();
  onTestFinished(() => localStorage.removeItem("sidevoice.deviceName"));
  const store = room([local]);
  expect(thisDevice().querySelector(".this-device-title")).not.toHaveTextContent("Ana’s laptop");
  localStorage.setItem("sidevoice.deviceName", "Ana’s laptop");
  act(() => { store.patch({ deviceName: "Ana’s laptop" }); });
  expect(thisDevice().querySelector(".this-device-title")).toHaveTextContent("Ana’s laptop");
});

// ---- Pair a new device (web#650): only under This device, from the app's own bridge.
const issueCode = (extra: Partial<LocalPairingCode> = {}) => vi.fn().mockResolvedValue({ code: "SV1.8F42-K7QD", expires_in: 90, reach: "direct" as const, ...extra });

test("Pair a new device is under This device only, and only where the app can issue a code", async () => {
  const done = { ...actions(), machineDevices: vi.fn().mockResolvedValue([]) };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  setBridge({ pairingCode: issueCode() });
  room([local, paired()]);
  await act(async () => {});
  expect(within(thisDevice()).getByRole("button", { name: "Pair a new device" })).toBeInTheDocument();
  // The remote machine's page, under Remote machines, never has it.
  expect(within(document.getElementById("machines")!).queryByRole("button", { name: "Pair a new device" })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Pair a new device" })).toHaveLength(1);
});

test("without a way to issue a code in the app, there is no Pair a new device", async () => {
  actions();
  setBridge({});
  room([local]);
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Pair a new device" })).toBeNull();
});

test("pressing it issues a code and shows it with its QR, a copy button and the time left, counting down", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  actions();
  const pairingCode = issueCode();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  setBridge({ pairingCode });
  room([local]);
  await act(async () => {});
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); });
  expect(pairingCode).toHaveBeenCalledOnce();
  expect(screen.getByText("SV1.8F42-K7QD")).toBeInTheDocument();
  await act(async () => { await vi.dynamicImportSettled(); });
  expect(screen.getByTestId("pairing-qr")).toBeInTheDocument();
  expect(screen.getByRole("timer")).toHaveTextContent("Expires in 1:30");
  await act(async () => { vi.advanceTimersByTime(5000); });
  expect(screen.getByRole("timer")).toHaveTextContent("Expires in 1:25");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy code" })); });
  expect(writeText).toHaveBeenCalledWith("SV1.8F42-K7QD");
  expect(screen.getByText("Pairing code copied.")).toBeInTheDocument();
});

test("when the code runs out it is gone and New code makes another", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  actions();
  const pairingCode = vi.fn().mockResolvedValueOnce({ code: "SV1.FIRST", expires_in: 3, reach: "direct" }).mockResolvedValue({ code: "SV1.SECOND", expires_in: 60, reach: "direct" });
  setBridge({ pairingCode });
  room([local]);
  await act(async () => {});
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); });
  expect(screen.getByText("SV1.FIRST")).toBeInTheDocument();
  await act(async () => { vi.advanceTimersByTime(3500); });
  expect(screen.queryByText("SV1.FIRST")).toBeNull();
  expect(screen.getByText("This code has expired. Make a new one to pair a device.")).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "New code" })); });
  expect(screen.getByText("SV1.SECOND")).toBeInTheDocument();
  expect(pairingCode).toHaveBeenCalledTimes(2);
});

test("a device that appears while the code is live refreshes the list and ends the code", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  const done = actions();
  setBridge({ pairingCode: issueCode({ expires_in: 600 }) });
  room([local]);
  await act(async () => {});
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); });
  done.localHostDevices.mockResolvedValue([{ device_id: "d-phone", name: "Pixel 8", kind: "code" }]);
  await act(async () => { vi.advanceTimersByTime(3100); });
  expect(screen.getAllByText("Pixel 8").length).toBeGreaterThan(0);
  expect(screen.getByText("Pixel 8 is paired.")).toBeInTheDocument();
  expect(screen.queryByText("SV1.8F42-K7QD")).toBeNull();
});

test("a failed issue says so and offers Retry", async () => {
  actions();
  const pairingCode = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue({ code: "SV1.OK", expires_in: 60, reach: "direct" });
  setBridge({ pairingCode });
  room([local]);
  await act(async () => {});
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); });
  expect(screen.getByText("Could not create a pairing code.")).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Retry" })); });
  expect(screen.getByText("SV1.OK")).toBeInTheDocument();
});

test.each(["dialog", "fullscreen"])("variant %s shows the code in a dialog; inline shows it in the page", async (variant) => {
  localStorage.setItem("sidevoice.variants", JSON.stringify({ pairDevice: variant }));
  onTestFinished(() => localStorage.removeItem("sidevoice.variants"));
  actions();
  setBridge({ pairingCode: issueCode() });
  room([local]);
  await act(async () => {});
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); });
  expect(document.querySelector(`dialog[data-layout="${variant === "fullscreen" ? "page" : "dialog"}"]`)?.textContent).toContain("SV1.8F42-K7QD");
});

const existing = { device_id: "d-tablet", name: "Tablet", kind: "code" };
const openCode = async () => { await act(async () => {}); await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a new device" })); }); };

test("devices that were already there when the list failed to load are not a device that used the code", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  const done = actions();
  done.localHostDevices.mockRejectedValueOnce(new Error("load")).mockRejectedValueOnce(new Error("snapshot")).mockResolvedValue([existing]);
  setBridge({ pairingCode: issueCode({ expires_in: 600 }) });
  room([local]);
  await openCode();
  await act(async () => { vi.advanceTimersByTime(3100); });
  await act(async () => { vi.advanceTimersByTime(3000); });
  expect(screen.queryByText(/is paired\./)).toBeNull();
  expect(screen.getByText("SV1.8F42-K7QD")).toBeInTheDocument();
  done.localHostDevices.mockResolvedValue([existing, { device_id: "d-phone", name: "Pixel 8", kind: "code" }]);
  await act(async () => { vi.advanceTimersByTime(3000); });
  expect(screen.getByText("Pixel 8 is paired.")).toBeInTheDocument();
});

test("a device revoked while a code is live never counts as paired, even if a stale read still lists it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  const done = actions();
  done.localHostDevices.mockResolvedValue([existing]);
  setBridge({ pairingCode: issueCode({ expires_in: 600 }) });
  room([local]);
  await openCode();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Revoke Tablet" })); });
  await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: "Revoke Tablet" })[0]); });
  expect(done.revokeLocalHostDevice).toHaveBeenCalledWith("d-tablet");
  // The revoked list is read, then a stale read that began before the revoke lands with the device back.
  done.localHostDevices.mockResolvedValue([existing]);
  await act(async () => { vi.advanceTimersByTime(3100); });
  expect(screen.queryByText(/is paired\./)).toBeNull();
  expect(screen.getByText("SV1.8F42-K7QD")).toBeInTheDocument();
});

test("the countdown starts when the code was asked for, not when the app answered", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  actions();
  const pairingCode = vi.fn(() => new Promise<LocalPairingCode>((resolve) => setTimeout(() => resolve({ code: "SV1.SLOW", expires_in: 60, reach: "direct" }), 20_000)));
  setBridge({ pairingCode });
  room([local]);
  await openCode();
  await act(async () => { vi.advanceTimersByTime(20_000); });
  expect(screen.getByText("SV1.SLOW")).toBeInTheDocument();
  expect(screen.getByRole("timer")).toHaveTextContent("Expires in 0:40");
});

test("the list is not read again while a read is still pending", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  onTestFinished(() => { vi.useRealTimers(); });
  const done = actions();
  setBridge({ pairingCode: issueCode({ expires_in: 600 }) });
  room([local]);
  await openCode();
  done.localHostDevices.mockClear();
  done.localHostDevices.mockImplementation(() => new Promise(() => {}));
  await act(async () => { vi.advanceTimersByTime(15_000); });
  expect(done.localHostDevices).toHaveBeenCalledOnce();
});
