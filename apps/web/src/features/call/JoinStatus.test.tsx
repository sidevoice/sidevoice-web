import { expect, test, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import { JoinStatus } from "./JoinStatus";
import { createRoomStore, installRoomBridge, RoomStoreContext } from "../../state/room-store";
import type { JoinStatusView } from "../../state/room-types";
import type { MachineLink, SessionFacts } from "../../state/room-session-state.js";

function renderJoin(join: JoinStatusView | null) {
  const store = createRoomStore();
  store.patch({joinStep:join?.step??null,joinProgress:join?.progress??null,joinFailure:join?.failed?join.text:''});
  installRoomBridge(store);
  render(
    <RoomStoreContext.Provider value={store}>
      <JoinStatus />
    </RoomStoreContext.Provider>,
  );
  return store;
}

test("no join, no line", () => {
  renderJoin(null);
  expect(document.getElementById("join-status")).not.toBeVisible();
});

test("a step is one quiet line, and a failure takes its place as an alert", () => {
  renderJoin({ step: "voice", text: "Preparing the voice (42 %)", progress: 42, failed: false });
  expect(screen.getByRole("status")).toHaveTextContent("Preparing the voice (42 %)");
  expect(document.getElementById("join-status")?.dataset.state).toBe("busy");

  act(() => {
    window.sidevoiceUI?.store?.patch({joinFailure:"The microphone is blocked for this page."});
  });
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent("The microphone is blocked for this page.");
  expect(document.getElementById("join-status")?.dataset.state).toBe("failed");
  expect(screen.getByRole("alert").querySelector(".ui-failure-details")).toBeNull();

  // What was raw about it is closed behind Details, after the line: never the line itself.
  act(() => {
    window.sidevoiceUI?.store?.patch({joinFailure:"Something went wrong with the machine.",joinFailureDetails:"TypeError\nFailed to fetch"});
  });
  const line = screen.getByRole("alert");
  expect(line.querySelector(".ui-alert-body")).toHaveTextContent(/^Something went wrong with the machine\.$/);
  expect(line.querySelector(".ui-failure-details > .ui-disclosure[aria-expanded=false]")).toHaveTextContent("Details");
  expect(line.querySelector(".ui-failure-details pre")!.textContent).toBe("TypeError\nFailed to fetch");
});

test("the line goes away once the call is up", () => {
  const store = renderJoin({ step: "room", text: "Entrando en la llamada", progress: null, failed: false });
  act(() => store.patch({ joinStep: null }));
  expect(document.getElementById("join-status")).not.toBeVisible();
});

const pairing = { fp: "fp-mac", host: "mac", urls: ["http://127.0.0.1:8768"], device_id: "d-1", paired_at: null, revoked: false };

test("with no machine to talk to the line says why before any tap, as a note, and goes when it answers", () => {
  const store = renderJoin(null);
  const link = (reach: MachineLink["reach"], via: MachineLink["via"] = ""): Partial<SessionFacts> => ({ machineLinks: { "fp-mac": { reach, via } } });
  // While the machine is still being looked for nothing is known, and nothing is said.
  act(() => store.patch({ pairings: [pairing], machinesReady: true, ...link("checking") }));
  expect(document.getElementById("join-status")).not.toBeVisible();
  act(() => store.patch(link("offline")));
  const line = document.getElementById("join-status")!;
  expect(line).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(/“mac” is not connected right now\. Check that it is on\.$/);
  expect(line.dataset.state).toBe("note");
  expect(line.querySelector(".join-status-dot")).toBeNull();   // a standing note, not a step in progress
  act(() => store.patch(link("away")));
  expect(screen.getByRole("status")).toHaveTextContent(/“mac” cannot be reached by any route/);

  // A join that found no machine says it as an alert; the machine answering takes both away.
  act(() => store.patch({ joinFailure: "“mac” cannot be reached." }));
  expect(screen.getByRole("alert")).toBeInTheDocument();
  act(() => store.patch({ joinFailure: "", ...link("ok", "node") }));
  expect(line).not.toBeVisible();
});

test("a device paired with nothing, or with a machine that revoked it, says so and what to do", () => {
  const store = renderJoin(null);
  act(() => store.patch({ pairings: [], machinesReady: true }));
  expect(screen.getByRole("status")).toHaveTextContent(/is not paired with any machine/);
  act(() => store.patch({ pairings: [{ ...pairing, revoked: true }], machineLinks: { "fp-mac": { reach: "revoked", via: "" } } }));
  expect(screen.getByRole("status")).toHaveTextContent(/“mac” no longer recognises this device.*new code/);
});

test("a paired machine that answered under another name says so, with the nginx line to copy and where it is explained, until an address proves", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    const store = renderJoin(null);
    const mismatch = { signedHost: "internal.lan", usedHost: "core.example.com" };
    const link = (reach: MachineLink["reach"], via: MachineLink["via"] = "", names?: typeof mismatch): Partial<SessionFacts> =>
      ({ machineLinks: { "fp-mac": { reach, via, ...(names ? { mismatch: names } : {}) } } });
    act(() => store.patch({ pairings: [pairing], machinesReady: true, ...link("mismatch", "", mismatch) }));
    const line = document.getElementById("join-status")!;
    expect(line).toBeVisible();
    // Said as an alert box, not as a quiet line (standing, so read out politely by the line's status region, not as an interruption):
    // the cause with both names, never "cannot be reached", and the fix under it.
    expect(screen.queryByRole("alert")).toBeNull();
    const alert = line.querySelector<HTMLElement>("[data-tone=warning]")!;
    expect(line).toHaveAttribute("role", "status");
    expect(line).toContainElement(alert);
    expect(alert.querySelector(".ui-alert-title")).toHaveTextContent("The machine answered, but for a different name: internal.lan, not core.example.com. Most likely a reverse proxy that doesn't pass on the original Host.");
    expect(alert).not.toHaveTextContent(/cannot be reached|Check that it is on/);
    expect(alert).toHaveTextContent("In nginx, add the line below to the location that proxies to the machine. Caddy, Traefik and Nginx Proxy Manager already do it.");
    expect(alert.querySelector("pre code")).toHaveTextContent(/^proxy_set_header Host \$host;$/);
    await act(async () => { within(alert).getByRole("button", { name: "Copy nginx line" }).click(); });
    expect(writeText).toHaveBeenCalledWith("proxy_set_header Host $host;");
    const docs = within(alert).getByRole("link", { name: /^Behind a reverse proxy/ });
    expect(docs).toHaveAttribute("href", "https://github.com/sidevoice/sidevoice-core#behind-a-reverse-proxy");
    expect(docs).toHaveAttribute("target", "_blank");
    expect(line.dataset.state).toBe("note");
    // A join that went to that machine says the same, as the failure it is, with the same fix.
    act(() => store.patch({ joinFailure: "The machine answered, but for a different name: internal.lan, not core.example.com. Most likely a reverse proxy that doesn't pass on the original Host." }));
    expect(line.dataset.state).toBe("failed");
    expect(line).toHaveAttribute("role", "alert");
    expect(line.querySelector("[data-tone=danger]")).toBeInTheDocument();
    expect(line.querySelector("pre code")).toHaveTextContent("proxy_set_header Host $host;");
    // Any other failure has no such fix; the machine proving itself takes all of it away.
    act(() => store.patch({ joinFailure: "The microphone is blocked for this page." }));
    expect(line.querySelector("pre")).toBeNull();
    act(() => store.patch({ joinFailure: "", ...link("ok", "node") }));
    expect(line).not.toBeVisible();
    expect(screen.queryByRole("link")).toBeNull();
    // Away again, for another reason: the plain note, with nothing to copy; the fix does not outlast its cause.
    act(() => store.patch(link("away")));
    expect(screen.getByRole("status")).toHaveTextContent(/“mac” cannot be reached by any route/);
    expect(document.querySelector("#join-status pre")).toBeNull();
  } finally {
    if (previousClipboard) Object.defineProperty(navigator, "clipboard", previousClipboard);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});
