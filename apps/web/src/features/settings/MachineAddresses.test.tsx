import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MachineAddresses } from "./MachineAddresses";
import { pairingError } from "../../services/device-pairing.js";
import type { MachineView } from "../../state/room-types";

afterEach(() => { cleanup(); localStorage.removeItem("sidevoice.variants"); });

const machine = (extra: Partial<MachineView> = {}): MachineView => ({ id: "fp-nuc", pairingId: "fp-nuc", host: "NUC", revoked: false, reach: "direct", state: "connected",
  addresses: ["https://nuc.example", "http://192.168.1.20:10829"], lastUrl: "http://192.168.1.20:10829", unprovenUrls: [], urls: ["https://nuc.example", "http://192.168.1.20:10829"], ...extra });
function actions(over: Record<string, unknown> = {}) {
  const done = { addMachineAddress: vi.fn().mockResolvedValue({ url: "https://x", proven: true }), removeMachineAddress: vi.fn().mockResolvedValue(undefined),
    checkMachineAddress: vi.fn().mockResolvedValue("reachable"), ...over };
  window.sidevoiceActions = done as unknown as typeof window.sidevoiceActions;
  return done;
}
const variant = (value: string) => localStorage.setItem("sidevoice.variants", JSON.stringify({ machineAddresses: value }));

test("A (default): each address is a row, the last good one marked, Check says what answers", async () => {
  const done = actions();
  render(<MachineAddresses machine={machine()} name="NUC" />);
  const row = document.querySelector<HTMLElement>('[data-address="http://192.168.1.20:10829"]')!;
  expect(within(row).getByText("Answered last")).toBeTruthy();
  fireEvent.click(within(row).getByRole("button", { name: /Check http:\/\/192/ }));
  await waitFor(() => expect(within(row).getByText("Reachable")).toBeTruthy());
  expect(done.checkMachineAddress).toHaveBeenCalledWith("fp-nuc", "http://192.168.1.20:10829");
});

test("add: the address typed goes to the app as written; one that did not prove itself asks before it is saved anyway", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "address-unproven")).mockResolvedValue({ url: "https://home.example", proven: false }) });
  render(<MachineAddresses machine={machine()} name="NUC" />);
  fireEvent.click(screen.getByRole("button", { name: "Add address" }));
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "home.example" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/didn't answer|answered as this machine|Nothing at this address/);
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "home.example", { replacing: null });
  fireEvent.click(screen.getByRole("button", { name: "Save anyway" }));
  await waitFor(() => expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "home.example", { replacing: null, saveUnproven: true }));
  await waitFor(() => expect(screen.queryByLabelText("Address")).toBeNull());
});

test("a list full of hidden loopback addresses is full too", () => {
  render(<MachineAddresses machine={machine({ addressCount: 16 })} name="NUC" />);
  expect(screen.getByRole("button", { name: "Add address" })).toBeDisabled();
});

test("edit in place sends the address it replaces; public plain http and a full list say why, in the form's words", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "address-insecure")).mockRejectedValueOnce(pairingError("x", "address-full")) });
  render(<MachineAddresses machine={machine()} name="NUC" />);
  fireEvent.click(screen.getByRole("button", { name: "Edit https://nuc.example" }));
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "http://203.0.113.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(/Unencrypted http:\/\/ is only for addresses on a private network/);
  expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "http://203.0.113.5", { replacing: "https://nuc.example" });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("A machine can keep up to 16 addresses. Remove one to add another.");
});

test("consent for private plain http is asked once and sent as insecure", async () => {
  const done = actions({ addMachineAddress: vi.fn().mockRejectedValueOnce(pairingError("x", "pairing-http-private")).mockResolvedValue({ url: "http://192.168.1.30:10829", proven: true }) });
  render(<MachineAddresses machine={machine()} name="NUC" />);
  fireEvent.click(screen.getByRole("button", { name: "Add address" }));
  fireEvent.change(screen.getByLabelText("Address"), { target: { value: "192.168.1.30" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(await screen.findByRole("button", { name: "Use it without encryption" }));
  await waitFor(() => expect(done.addMachineAddress).toHaveBeenLastCalledWith("fp-nuc", "192.168.1.30", { replacing: null, insecure: true }));
});

test("removing the last address is refused and says so; the list at 16 cannot add", async () => {
  actions({ removeMachineAddress: vi.fn().mockRejectedValue(pairingError("x", "address-last")) });
  const { unmount } = render(<MachineAddresses machine={machine({ addresses: ["https://nuc.example"] })} name="NUC" />);
  fireEvent.click(screen.getByRole("button", { name: "Remove https://nuc.example" }));
  await screen.findByText("This is the last address. Add another before removing it.");
  unmount();
  const urls = Array.from({ length: 16 }, (_, index) => "https://m" + index + ".example");
  render(<MachineAddresses machine={machine({ addresses: urls, urls })} name="NUC" />);
  expect((screen.getByRole("button", { name: "Add address" }) as HTMLButtonElement).disabled).toBe(true);
});

test("unproven addresses carry a warning badge; a remote machine only, and a revoked one has none", () => {
  actions();
  const { container, rerender } = render(<MachineAddresses machine={machine({ unprovenUrls: ["https://nuc.example"] })} name="NUC" />);
  expect(within(container.querySelector<HTMLElement>('[data-address="https://nuc.example"]')!).getByText("Unverified")).toBeTruthy();
  rerender(<MachineAddresses machine={machine({ revoked: true })} name="NUC" />);
  expect(container.textContent).toBe("");
  rerender(<MachineAddresses machine={machine({ local: true })} name="NUC" />);
  expect(container.textContent).toBe("");
});

test("B: a compact list, an address opens its dialog (edit, Check, Remove)", async () => {
  variant("dialog");
  const done = actions();
  render(<MachineAddresses machine={machine()} name="NUC" />);
  fireEvent.click(screen.getByRole("button", { name: "Edit https://nuc.example" }));
  const dialog = await screen.findByRole("dialog", { hidden: true });
  expect(within(dialog).getByText("Addresses of NUC")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Check" }));
  await waitFor(() => expect(done.checkMachineAddress).toHaveBeenCalledWith("fp-nuc", "https://nuc.example"));
});

test("C: chips, and one dialog that edits the whole list", async () => {
  variant("chips");
  actions();
  const { container } = render(<MachineAddresses machine={machine()} name="NUC" />);
  expect(container.querySelectorAll(".address-chip")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Edit addresses" }));
  const dialog = await screen.findByRole("dialog", { hidden: true });
  expect(within(dialog).getByRole("button", { name: "Add address" })).toBeTruthy();
});
