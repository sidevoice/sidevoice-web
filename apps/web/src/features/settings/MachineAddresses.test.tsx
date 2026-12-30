import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MachineAddresses } from "./MachineAddresses";
import { pairingError } from "../../services/device-pairing.js";
import type { MachineView } from "../../state/room-types";

afterEach(cleanup);

const NUC = "https://nuc.example", LAN = "https://192.168.1.20:10829";
const machine = (extra: Partial<MachineView> = {}): MachineView => ({ id: "fp-nuc", pairingId: "fp-nuc", host: "NUC", revoked: false, reach: "direct", state: "connected",
  addresses: [NUC, LAN], lastUrl: LAN, urls: [NUC, LAN], ...extra });
const hostMismatch = (signedHost = "internal.lan", usedHost = "proxy.example") => Object.assign(pairingError("x", "host-mismatch"), { signedHost, usedHost });
function actions(over: Record<string, unknown> = {}) {
  const done = { addMachineAddress: vi.fn().mockResolvedValue({ url: "https://x" }), removeMachineAddress: vi.fn().mockImplementation(async (_fp: string, url: string) => ({ url, index: 0, last: false })),
    restoreMachineAddress: vi.fn().mockResolvedValue(undefined), ...over };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  return done;
}
const rowOf = (url: string) => document.querySelector<HTMLElement>(`[data-address="${url}"]`)!;
const add = (text: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Add address" }));
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
};

test("each address is a row of plain text, https:// left out, with two icon buttons at its end; a public name says its server reads what passes", () => {
  actions();
  render(<MachineAddresses machine={machine()} />);
  const proxy = rowOf(NUC), own = rowOf(LAN), label = "The server that answers at this name can read everything that passes through it.";
  expect(within(proxy).getByText("nuc.example").tagName).toBe("CODE");
  expect(within(proxy).getByText(label)).toBeInTheDocument();
  expect(within(own).getByText("192.168.1.20:10829").tagName).toBe("CODE");
  expect(within(own).queryByText(label)).toBeNull();
  expect(within(own).getByRole("button", { name: "Edit 192.168.1.20:10829" })).toBeTruthy();
  expect(within(own).getByRole("button", { name: "Remove 192.168.1.20:10829" })).toBeTruthy();
});

test("the only status is an Active tag, on the address in use (the one that answered last); no word and no dot for anything else", () => {
  actions();
  const { rerender } = render(<MachineAddresses machine={machine()} />);
  expect(within(rowOf(LAN)).getByText("Active")).toBeTruthy();
  expect(within(rowOf(NUC)).queryByText("Active")).toBeNull();
  expect(screen.getAllByText("Active")).toHaveLength(1);
  // None answered yet: none is marked. Nothing else is ever said of an address.
  rerender(<MachineAddresses machine={machine({ lastUrl: null })} />);
  expect(screen.queryByText("Active")).toBeNull();
  for (const gone of [/Answered last/, /Reachable/, /Not reachable/, /Did not answer as this machine/, /Not allowed from here/, /Checking/, /Unverified/]) expect(screen.queryByText(gone)).toBeNull();
  expect(document.querySelector(".address-status")).toBeNull();
});

test("the title has no paragraph under it: an (i) beside it says what the list is, as a tooltip", async () => {
  actions();
  const { container } = render(<MachineAddresses machine={machine()} />);
  expect(container.textContent).not.toMatch(/Where this device reaches/);
  expect(container.textContent).not.toMatch(/kept on this device only/);
  const tip = screen.getByRole("button", { name: "About addresses" });
  expect(tip).toHaveClass("ui-infotip");
  expect(tip.parentElement).toBe(screen.getByRole("heading", { name: "Addresses" }).parentElement);
  await act(async () => { fireEvent.click(tip); });
  expect(screen.getByRole("tooltip")).toHaveTextContent("The addresses this machine can be reached at.");
});

test("add: the address typed goes to the app as written; one that did not answer as this machine is refused under the field, with nothing to save anyway", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "address-not-this-machine")).mockResolvedValue({ url: "https://home.example" }) });
  render(<MachineAddresses machine={machine()} />);
  add("home.example");
  await screen.findByText("Nothing at this address answered as this machine. Check the address, or that Sidevoice runs there.");
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "home.example", { replacing: null });
  expect(screen.queryByRole("button", { name: /Save anyway/ })).toBeNull();
  expect(screen.queryByText(/Unverified/)).toBeNull();
  // Typing again clears the refusal; the next try goes through and the field closes.
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "home.example:8443" } });
  expect(screen.queryByText(/Nothing at this address answered/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByLabelText("Address")).toBeNull());
});

test("add: a machine answering under another name is refused under the field with the pairing screen's words and fix", async () => {
  actions({ addMachineAddress: vi.fn().mockRejectedValue(hostMismatch()) });
  render(<MachineAddresses machine={machine()} />);
  add("proxy.example");
  await screen.findByText(/answered, but for a different name: internal\.lan, not proxy\.example/);
  expect(screen.getByText("proxy_set_header Host $host;")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Behind a reverse proxy/ })).toBeTruthy();
  expect(screen.getByLabelText("Address")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /anyway/i })).toBeNull();
});

test("editing an address is proved too: the refusal is said under the field, in the row's place, and the row is not changed", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValue(hostMismatch("internal.lan", "other.example")) });
  render(<MachineAddresses machine={machine()} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit nuc.example" }));
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "other.example" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/not other\.example/);
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "other.example", { replacing: NUC });
  expect(done.removeMachineAddress).not.toHaveBeenCalled();
});

test("a list full of hidden loopback addresses is full too: Add address is blocked and says why", () => {
  actions();
  render(<MachineAddresses machine={machine({ addressCount: 16 })} />);
  const button = screen.getByRole("button", { name: "Add address" });
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("A machine can keep up to 16 addresses. Remove one to add another.").id).toBe(button.getAttribute("aria-describedby"));
});

test("edit in place sends the address it replaces; plain http and a full list say why, in the form's words", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "address-insecure")).mockRejectedValueOnce(pairingError("x", "address-full")) });
  render(<MachineAddresses machine={machine()} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit nuc.example" }));
  // The row becomes the field, in its place, with the address in it as stored.
  expect((screen.getByLabelText("Address") as HTMLInputElement).value).toBe(NUC);
  expect(rowOf(NUC)).toBeNull();
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "http://203.0.113.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/Sidevoice never connects to another computer without encryption/);
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "http://203.0.113.5", { replacing: NUC });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findAllByText("A machine can keep up to 16 addresses. Remove one to add another.");
});

test("Cancel and Escape put the row back", () => {
  actions();
  render(<MachineAddresses machine={machine()} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit nuc.example" }));
  fireEvent.keyDown(screen.getByLabelText("Address"), { key: "Escape" });
  expect(screen.queryByLabelText("Address")).toBeNull();
  expect(rowOf(NUC)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Add address" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByLabelText("Address")).toBeNull();
});

test("what answered there instead is said under the field, and nothing offers to go on", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "machine-unencrypted")).mockRejectedValueOnce(pairingError("x", "machine-uncertified")).mockRejectedValueOnce(pairingError("x", "machine-untrusted")) });
  render(<MachineAddresses machine={machine()} />);
  add("192.168.1.30");
  await screen.findByText(/^This address answered without encryption\..*Update Sidevoice on that computer\.$/);
  expect(screen.queryByRole("button", { name: /anyway|without encryption/i })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/^This machine's public name has no valid certificate\..*IP address/);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/^Something else answered at this address, not this machine\./);
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "192.168.1.30", { replacing: null });
});

test("Remove is one press and asks nothing; it says what went, and Undo puts the exact entry back without proving it again", async () => {
  const entry = { url: LAN, index: 1, last: true };
  const done = actions({ removeMachineAddress: vi.fn().mockResolvedValue(entry) });
  const { rerender } = render(<MachineAddresses machine={machine()} />);
  fireEvent.click(within(rowOf(LAN)).getByRole("button", { name: "Remove 192.168.1.20:10829" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await screen.findByText(/Removed 192\.168\.1\.20:10829\./);
  expect(done.removeMachineAddress).toHaveBeenCalledWith("fp-nuc", LAN);
  // The app took it out of the list.
  rerender(<MachineAddresses machine={machine({ addresses: [NUC], urls: [NUC], lastUrl: null })} />);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(done.restoreMachineAddress).toHaveBeenCalledWith("fp-nuc", entry));
  // Nothing was asked of the machine: no proof, no add.
  expect(done.addMachineAddress).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).toBeNull());
});

test("with one address there is no Remove", () => {
  actions();
  render(<MachineAddresses machine={machine({ addresses: [NUC], urls: [NUC] })} />);
  expect(within(rowOf(NUC)).queryByRole("button", { name: /Remove/ })).toBeNull();
  expect(within(rowOf(NUC)).getByRole("button", { name: "Edit nuc.example" })).toBeTruthy();
});

test("a removal the store refuses says why, and the list at 16 cannot add", async () => {
  actions({ removeMachineAddress: vi.fn().mockRejectedValue(pairingError("x", "address-last")) });
  const { unmount } = render(<MachineAddresses machine={machine()} />);
  fireEvent.click(within(rowOf(NUC)).getByRole("button", { name: "Remove nuc.example" }));
  await screen.findByText("The only address that works now: add another before removing it.");
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  unmount();
  const urls = Array.from({ length: 16 }, (_, index) => "https://m" + index + ".example");
  render(<MachineAddresses machine={machine({ addresses: urls, urls })} />);
  expect(screen.getByRole("button", { name: "Add address" }).getAttribute("aria-disabled")).toBe("true");
});

test("a remote machine only: a revoked one and this device's own have none", () => {
  actions();
  const { container, rerender } = render(<MachineAddresses machine={machine({ revoked: true })} />);
  expect(container.textContent).toBe("");
  rerender(<MachineAddresses machine={machine({ local: true })} />);
  expect(container.textContent).toBe("");
});
