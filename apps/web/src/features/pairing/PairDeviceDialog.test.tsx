import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { PairDeviceDialog, type PairedDevices } from "./PairDeviceDialog";
import type { LocalPairingCode } from "../../host";

/* Pair a device: a code asked for as it opens, shown as a QR with its time left and its text to copy; the time left told
 * to a screen reader each minute and under thirty seconds, never each second; run out, faded and replaced on New code;
 * failed, said with Retry. */

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-01T12:00:00Z")); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const CODE = "SV1.eyJ2IjoxLCJmcCI6IldXV1ciLCJob3N0IjoiTWFjQm9vayJ9";
const made = (extra: Partial<LocalPairingCode> = {}): LocalPairingCode => ({ code: CODE, expires_in: 600, reach: "direct", ...extra });

/** A promise the test settles by hand: the app's answer, when the test says. */
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

/** The dialog behind its button, as Paired devices has it. */
function Host({ create, paired, onClose = () => {} }: { create: () => Promise<LocalPairingCode>; paired?: PairedDevices; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)}>Pair a device</button>
    <PairDeviceDialog open={open} create={create} paired={paired} onClose={() => { setOpen(false); onClose(); }} />
  </>;
}

const dialog = () => screen.getByRole("dialog", { name: "Pair a device" });
const status = () => within(dialog()).getAllByRole("status").find((node) => node.classList.contains("sr-only"))!;
const later = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
async function open(create: () => Promise<LocalPairingCode>, paired?: PairedDevices) {
  render(<Host create={create} paired={paired} />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a device" })); });
}

test("it opens at once, asks for a code, and shows it: the QR with the brand's tile, the time left, the text with Copy code", async () => {
  const answer = deferred<LocalPairingCode>();
  const create = vi.fn(() => answer.promise);
  await open(create);
  expect(create).toHaveBeenCalledOnce();
  // Its line of description, read out with its title.
  expect(dialog()).toHaveAccessibleDescription(/Scan this with the Sidevoice app on your phone/);
  // Meanwhile: that it is being made, in sight and to a screen reader.
  expect(within(dialog()).getByRole("progressbar", { name: "Creating a pairing code…" })).toBeInTheDocument();
  expect(status()).toHaveTextContent("Creating a pairing code…");

  await act(async () => { answer.resolve(made()); });
  const qr = within(dialog()).getByRole("img", { name: "Pairing code as a QR code" });
  // QrCode's one look, the brand's tile in its centre (its berenjena ground, its corners 15% of its side) in a smooth white ring.
  expect(qr.querySelector(".ui-qr-mark svg rect[rx='3.6'][fill='#4a2f6b']")).not.toBeNull();
  expect(qr.querySelector(".ui-qr-badge")).not.toBeNull();
  expect(within(dialog()).queryByRole("progressbar")).toBeNull();
  expect(within(dialog()).getByText("Expires in 10:00")).toBeInTheDocument();
  expect(dialog().querySelector(".pair-device-text code")?.textContent).toBe(CODE);
  expect(within(dialog()).getByRole("button", { name: "Copy code" })).toBeInTheDocument();
  expect(status()).toHaveTextContent("The code expires in 10 minutes.");
  // Nothing more to press than Close (and its ×): New code only once it ran out.
  expect(within(dialog()).queryByRole("button", { name: "New code" })).toBeNull();
  expect(within(dialog()).getByRole("button", { name: "Close" })).toBeInTheDocument();
});

test("the time left shows to the second, and a screen reader is told it each minute and once under thirty seconds, never each second", async () => {
  await open(async () => made());
  await act(async () => {});
  const told: string[] = [];
  const note = () => { const now = status().textContent ?? ""; if (told[told.length - 1] !== now) told.push(now); };
  note();
  // A redraw lands a moment after the second it waits for: looked at a tenth of a second into each one.
  await later(1100);
  expect(within(dialog()).getByText("Expires in 9:59")).toBeInTheDocument();
  note();
  // Then every five seconds to the end: anything said in between would show as a text of its own.
  for (let second = 1; second < 600; second += 5) { await later(5000); note(); }
  expect(told).toEqual([
    "The code expires in 10 minutes.", "The code expires in 9 minutes.", "The code expires in 8 minutes.", "The code expires in 7 minutes.",
    "The code expires in 6 minutes.", "The code expires in 5 minutes.", "The code expires in 4 minutes.", "The code expires in 3 minutes.",
    "The code expires in 2 minutes.", "The code expires in 1 minute.", "The code expires in less than 30 seconds.",
    "This code has expired. Make a new one to pair a device.",
  ]);
}, 20_000);

test("in its last thirty seconds the time left turns amber", async () => {
  await open(async () => made());
  await act(async () => {});
  await later(569_100);
  expect(within(dialog()).getByText("Expires in 0:31").closest(".ui-badge")).not.toHaveAttribute("data-status");
  await later(1000);
  const badge = within(dialog()).getByText("Expires in 0:30").closest(".ui-badge")!;
  expect(badge.getAttribute("data-status") ?? badge.getAttribute("data-tone")).toMatch(/attention|warning/);
  expect(status()).toHaveTextContent("The code expires in less than 30 seconds.");
});

test("run out, the QR fades past reading and is hidden from a screen reader, the text goes, and New code makes another", async () => {
  const create = vi.fn(async () => made()).mockResolvedValueOnce(made({ code: "SV1.first" })).mockResolvedValueOnce(made({ code: "SV1.second" }));
  await open(create);
  await act(async () => {});
  within(dialog()).getByRole("button", { name: "Copy code" }).focus();
  await later(600_100);
  expect(dialog().querySelector(".pair-device-code")).toHaveAttribute("data-faded");
  expect(dialog().querySelector(".pair-device-symbol")).toHaveAttribute("aria-hidden", "true");
  expect(within(dialog()).queryByRole("img")).toBeNull();
  expect(dialog().querySelector(".pair-device-text")).toBeNull();
  expect(within(dialog()).queryByText(/^Expires in/)).toBeNull();
  expect(dialog().querySelector(".ui-alert")).toHaveTextContent("This code has expired. Make a new one to pair a device.");
  expect(status()).toHaveTextContent("This code has expired. Make a new one to pair a device.");
  // The copy button went with the code it copied: the focus goes to New code, not to the page.
  const renew = within(dialog()).getByRole("button", { name: "New code" });
  expect(renew).toHaveFocus();

  await act(async () => { fireEvent.click(renew); });
  expect(create).toHaveBeenCalledTimes(2);
  expect(dialog().querySelector(".pair-device-text code")?.textContent).toBe("SV1.second");
  expect(dialog().querySelector(".pair-device-code")).not.toHaveAttribute("data-faded");
  expect(within(dialog()).getByText("Expires in 10:00")).toBeInTheDocument();
  expect(within(dialog()).queryByRole("button", { name: "New code" })).toBeNull();
  // New code went with the code that ran out: the focus goes to the new code's copy button.
  expect(within(dialog()).getByRole("button", { name: "Copy code" })).toHaveFocus();
});

test("while New code makes another, the one that ran out stays faded and New code stays where it was, busy", async () => {
  const second = deferred<LocalPairingCode>();
  const create = vi.fn(async () => made()).mockResolvedValueOnce(made()).mockImplementationOnce(() => second.promise);
  await open(create);
  await act(async () => {});
  await later(600_100);
  await act(async () => { fireEvent.click(within(dialog()).getByRole("button", { name: "New code" })); });
  const renew = within(dialog()).getByRole("button", { name: "New code" });
  expect(renew).toHaveAttribute("aria-busy", "true");
  // A second press while it makes one asks for nothing more.
  await act(async () => { fireEvent.click(renew); });
  expect(create).toHaveBeenCalledTimes(2);
  expect(dialog().querySelector(".pair-device-code")).toHaveAttribute("data-faded");
  expect(status()).toHaveTextContent("Creating a pairing code…");
  await act(async () => { second.resolve(made({ code: "SV1.again" })); });
  expect(dialog().querySelector(".pair-device-text code")?.textContent).toBe("SV1.again");
});

test("what failed is an Alert, with Retry in New code's place; Retry asks again", async () => {
  const create = vi.fn(async () => made()).mockRejectedValueOnce({ key: "core.unreachable" });
  await open(create);
  await act(async () => {});
  expect(within(dialog()).getByRole("alert")).toHaveTextContent("Could not create a pairing code.");
  expect(within(dialog()).queryByRole("img")).toBeNull();
  await act(async () => { fireEvent.click(within(dialog()).getByRole("button", { name: "Retry" })); });
  expect(create).toHaveBeenCalledTimes(2);
  expect(within(dialog()).queryByRole("alert")).toBeNull();
  expect(within(dialog()).getByRole("img", { name: "Pairing code as a QR code" })).toBeInTheDocument();
});

test("an answer without a code is a failure too", async () => {
  await open(async () => ({ expires_in: 600, reach: "direct" }) as unknown as LocalPairingCode);
  await act(async () => {});
  expect(within(dialog()).getByRole("alert")).toHaveTextContent("Could not create a pairing code.");
});

test("a code this machine says other devices cannot reach says so under it", async () => {
  await open(async () => made({ reach: "local-only" }));
  await act(async () => {});
  expect(within(dialog()).getByText("This machine can only be reached from this computer right now.")).toBeInTheDocument();
});

test("a lifetime the page cannot read shows the code without a countdown, never an invented one", async () => {
  await open(async () => ({ code: CODE, reach: "direct" }) as unknown as LocalPairingCode);
  await act(async () => {});
  expect(dialog().querySelector(".pair-device-text code")?.textContent).toBe(CODE);
  expect(within(dialog()).queryByText(/^Expires in/)).toBeNull();
  await later(3_600_000);
  expect(within(dialog()).queryByRole("button", { name: "New code" })).toBeNull();
});

test("closed while the code is on its way, its answer is dropped; opened again, it asks afresh", async () => {
  const first = deferred<LocalPairingCode>();
  const create = vi.fn(() => first.promise).mockImplementationOnce(() => first.promise).mockImplementationOnce(async () => made({ code: "SV1.fresh" }));
  const onClose = vi.fn();
  render(<Host create={create} onClose={onClose} />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a device" })); });
  await act(async () => { fireEvent.click(within(dialog()).getByRole("button", { name: "Close" })); });
  expect(onClose).toHaveBeenCalledOnce();
  await act(async () => { first.resolve(made({ code: "SV1.stale" })); });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pair a device" })); });
  expect(create).toHaveBeenCalledTimes(2);
  expect(dialog().querySelector(".pair-device-text code")?.textContent).toBe("SV1.fresh");
  expect(document.body.textContent).not.toContain("SV1.stale");
});

test("the time left is counted from when the code was asked for: a slow answer never shows more than the machine gave", async () => {
  const answer = deferred<LocalPairingCode>();
  await open(() => answer.promise);
  await later(4000);
  await act(async () => { answer.resolve(made()); });
  expect(within(dialog()).getByText("Expires in 9:56")).toBeInTheDocument();
});

// ----- the code used: whoever saw it could be who used it, so this computer says who paired -----
const PHONE = { device_id: "d-phone", name: "Ana's iPhone", kind: "code" }, NEW = { device_id: "d-new", name: "Pixel", kind: "code" };

test("a device that pairs while the code is shown is said, the code goes, and it can be revoked there", async () => {
  let list = [PHONE, { device_id: "d-local", kind: "local" }], undone!: () => void;
  const revoke = vi.fn(() => new Promise<void>((resolve) => { undone = resolve; }));
  const create = vi.fn(async () => made());
  await open(create, { list: async () => list, revoke });
  await later(4_000);
  // Who was paired already is nobody new.
  expect(within(dialog()).getByRole("img", { name: "Pairing code as a QR code" })).toBeInTheDocument();
  list = [NEW, ...list];
  await later(2_100);
  const notice = within(dialog()).getByText("“Pixel” is now paired").closest<HTMLElement>(".ui-alert")!;
  expect(notice).toHaveTextContent("Not you? Revoke it: until then it can use this computer as you do.");
  // The code was used: nothing of it is left to scan or copy.
  expect(within(dialog()).queryByRole("img", { name: "Pairing code as a QR code" })).toBeNull();
  expect(within(dialog()).queryByRole("button", { name: "Copy code" })).toBeNull();
  const button = within(notice).getByRole("button", { name: "Revoke Pixel" });
  await act(async () => { button.click(); });
  expect(button).toHaveAttribute("aria-busy", "true");
  await act(async () => { undone(); });
  expect(revoke).toHaveBeenCalledExactlyOnceWith("d-new");
  expect(within(dialog()).getByText("Device revoked.")).toBeInTheDocument();
  // Another code when wanted.
  await act(async () => { within(dialog()).getByRole("button", { name: "New code" }).click(); });
  expect(create).toHaveBeenCalledTimes(2);
  expect(within(dialog()).getByRole("img", { name: "Pairing code as a QR code" })).toBeInTheDocument();
});

test("a list that cannot be read says nothing and is read again; a revoking that fails says so and can be tried again", async () => {
  const list = vi.fn().mockRejectedValueOnce(new Error("away")).mockResolvedValueOnce([PHONE]).mockRejectedValueOnce(new Error("away")).mockResolvedValue([PHONE, NEW]);
  const revoke = vi.fn().mockRejectedValueOnce(new Error("away")).mockResolvedValue(undefined);
  await open(async () => made(), { list, revoke });
  await later(4_100);
  expect(within(dialog()).queryByText(/is now paired/)).toBeNull();
  await later(2_100);
  expect(within(dialog()).getByText("“Pixel” is now paired")).toBeInTheDocument();
  await act(async () => { within(dialog()).getByRole("button", { name: "Revoke Pixel" }).click(); });
  expect(within(dialog()).getByText("The action could not be completed. Try again.")).toBeInTheDocument();
  await act(async () => { within(dialog()).getByRole("button", { name: "Revoke Pixel" }).click(); });
  expect(within(dialog()).getByText("Device revoked.")).toBeInTheDocument();
  // Closed, nothing is read any more.
  await act(async () => { within(dialog()).getByRole("button", { name: "Close" }).click(); });
  const reads = list.mock.calls.length;
  await later(10_000);
  expect(list.mock.calls.length).toBe(reads);
});
