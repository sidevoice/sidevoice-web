import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { PairDeviceDialog, PairDeviceSurface } from "./PairDeviceDialog";
import { DialogInPlace } from "@sidevoice/ui/primitives";
import { MachineList, ThisComputerSettings } from "../room/MachineList";
import { Button } from "@sidevoice/ui/primitives";
import type { LocalPairingCode } from "../../host";
import type { HostDeviceView } from "../../state/room-types";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";

/* Pair a device (Settings › This device › Paired devices): this computer gives another device a one-time pairing code. The
 * dialog opens at once and asks the app for a code; then the code as a QR (QrCode's one look: the brand's tile in its centre,
 * at Q; Primitives/QrCode › Final), how long it has left (a badge to the second, amber in its last thirty seconds; a screen
 * reader is told each minute and once under thirty seconds), and the code as text with Copy code. Run out, the QR fades and
 * blurs past reading, the text goes and New code (primary) makes another; what failed is an Alert, with Retry in the same
 * place. Close, and its ×, close it.
 *
 * The states are the dialog drawn in place (PairDeviceSurface), each asking a stand-in app for its code: a fresh one, one
 * with 25 seconds left (it runs out as you watch), one already run out, an app that fails, one still making it, and a
 * machine others cannot reach. On a phone it is the whole screen: the Phone story is the real modal at a phone's size.
 * Paired devices is the real section on a room with this computer, in the desktop app (Pair a device at its head, which
 * opens the real dialog) and in a browser, where codes are made on the machine itself (the command to run there). */

/** A pairing code as this computer's service gives one: `SV1.` and its payload, base64url (some 300 characters). */
const CODE = "SV1." + btoa(JSON.stringify({ v: 1, fp: "Q2v7nW1xYk8pRz3sTb6uHc0dLf5gJm9aEo4iXq2yVwN", host: "MacBook",
  urls: ["https://192.168.1.20:10829", "https://100.64.0.9:10829", "http://127.0.0.1:10829"], secret: "c2VjcmV0LW9uZS10aW1lLXBhaXJpbmctc2VjcmV0", exp: 1764590000 }))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A stand-in app's code: lasting `seconds`, reachable or not by other devices. */
const lasting = (seconds: number, reach: LocalPairingCode["reach"] = "direct") => async (): Promise<LocalPairingCode> => ({ code: CODE, expires_in: seconds, reach });
/** An app that cannot make one; and one still making it. */
const failing = async (): Promise<LocalPairingCode> => { throw { key: "core.unreachable" }; };
const making = () => new Promise<LocalPairingCode>(() => {});
const noop = () => {};
/** A machine another device pairs with a moment after the dialog opens: "Ana's iPhone", revoked when asked. */
const joining = () => {
  let looks = 0;
  return { list: async (): Promise<HostDeviceView[]> => looks++ ? [{ device_id: "d-new", name: "Ana’s iPhone", kind: "code" }] : [], revoke: async () => undefined };
};

function Specimen({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>{note}</span>
      <div className="catalogue-dialog-preview" style={{ width: 488 }}><DialogInPlace>{children}</DialogInPlace></div>
    </div>
  );
}

const meta = {
  title: "Product/Settings/PairDeviceDialog",
  component: PairDeviceSurface,
  args: { create: lasting(600), onClose: noop },
  parameters: { catalogue: { width: 1080 } },
} satisfies Meta<typeof PairDeviceSurface>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every state side by side, each drawn in place. */
export const States: Story = {
  render: () => (
    <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32, flexWrap: "wrap" }}>
      <Specimen name="Fresh" note="10 minutes left: the QR, its time left, the code to copy"><PairDeviceSurface create={lasting(600)} onClose={noop} /></Specimen>
      <Specimen name="About to expire" note="25 seconds left: amber, said once under thirty; it runs out as you watch"><PairDeviceSurface create={lasting(25)} onClose={noop} /></Specimen>
      <Specimen name="Expired" note="faded past reading, the text gone, New code (primary)"><PairDeviceSurface create={lasting(0)} onClose={noop} /></Specimen>
      <Specimen name="Couldn’t make one" note="an Alert (danger), Retry in New code’s place"><PairDeviceSurface create={failing} onClose={noop} /></Specimen>
      <Specimen name="Being made" note="the room its QR will take, and that it is being made"><PairDeviceSurface create={making} onClose={noop} /></Specimen>
      <Specimen name="Others can’t reach this machine" note="the code, and under it that only this computer reaches it now"><PairDeviceSurface create={lasting(600, "local-only")} onClose={noop} /></Specimen>
      <Specimen name="A device paired" note="two seconds in: the code goes; who paired, and the way to undo it"><PairDeviceSurface create={lasting(600)} paired={joining()} onClose={noop} /></Specimen>
    </div>
  ),
};

/** A device paired with the code: the code goes, and the dialog says who, with the way to undo it. */
export const Paired: Story = { name: "A device paired", args: { create: lasting(600), paired: joining() }, decorators: [(Story) => <div className="catalogue-dialog-preview" style={{ width: 488 }}><DialogInPlace><Story /></DialogInPlace></div>] };

/** A fresh code: ten minutes left. */
export const Fresh: Story = { args: { create: lasting(600) }, decorators: [(Story) => <div className="catalogue-dialog-preview" style={{ width: 488 }}><DialogInPlace><Story /></DialogInPlace></div>] };

/** Twenty-five seconds left: the time left amber; it runs out as you watch, and New code comes. */
export const AboutToExpire: Story = { name: "About to expire", args: { create: lasting(25) }, decorators: Fresh.decorators };

/** Run out: the QR faded and blurred past reading, the text gone, the Alert, New code (primary). */
export const Expired: Story = { args: { create: lasting(0) }, decorators: Fresh.decorators };

/** The app could not make one: an Alert, and Retry. */
export const Failed: Story = { name: "Error", args: { create: failing }, decorators: Fresh.decorators };

/** The real dialog, a modal, at a phone's size: the whole screen, the QR at its size under the line, the footer in sight.
 *  Open as the page draws it; Close, then Pair a device opens it again. On a page of its own (a modal would cover the
 *  docs). */
export const Phone: Story = {
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <Reopenable create={lasting(600)} />,
};

function Reopenable({ create }: { create: () => Promise<LocalPairingCode> }) {
  const [open, setOpen] = useState(true);
  return <div style={{ padding: 16 }}>
    <Button variant="secondary" onClick={() => setOpen(true)}>Pair a device</Button>
    <PairDeviceDialog open={open} create={create} onClose={() => setOpen(false)} />
  </div>;
}

const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const THIS = { fp: "fp-local", host: "MacBook", urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false, local: true };
const NUC = { fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const DEVICES: HostDeviceView[] = [
  { device_id: "d-phone", name: "Ana’s iPhone", kind: "code", created_at: "2026-11-20T09:12:00Z", last_seen_at: "2026-12-01T08:40:00Z" },
  { device_id: "d-tablet", name: "Kitchen tablet", kind: "code", created_at: "2026-10-02T18:30:00Z", last_seen_at: "2026-11-28T21:05:00Z" },
];
/** The room's actions these sections read: each machine's devices, and revoking one (nothing is revoked here). */
function withActions() {
  const before = window.sidevoiceActions;
  window.sidevoiceActions = { ...before, localHostDevices: async () => DEVICES, machineDevices: async () => DEVICES, revokeLocalHostDevice: async () => undefined,
    revokeMachineDevice: async () => undefined, loadHostAgents: async () => undefined, openPairing: noop } as unknown as typeof window.sidevoiceActions;
  return () => { window.sidevoiceActions = before; };
}

/** The desktop app, which makes this computer's codes: Paired devices with Pair a device at its head. Press it: the real
 *  dialog, a modal on this page. */
export const PairedDevices: Story = {
  name: "Paired devices (desktop app)",
  beforeEach: withActions,
  parameters: { catalogue: { width: 720 } },
  render: () => {
    const app = desktopApp();
    return <AppHost members={{ ...app, localHost: { ...(app.localHost as Record<string, unknown>), pairingCode: lasting(600) } }}>
      <SeededRoom facts={{ inApp: true, localHostAvailable: true, machinesReady: true, localHostStatus: RUNNING, pairings: [THIS],
        machineLinks: { [THIS.fp]: { reach: "ok", via: "node" } } }}>
        <div style={{ maxWidth: 640 }}><ThisComputerSettings /></div>
      </SeededRoom>
    </AppHost>;
  },
};

/** A browser, on another machine's page: codes are made on the machine itself, so the command to run there (or to have an
 *  agent there run), under the list. */
export const PairedDevicesInBrowser: Story = {
  name: "Paired devices (a browser, another machine)",
  beforeEach: withActions,
  parameters: { catalogue: { width: 720 } },
  render: () => (
    <SeededRoom facts={{ machinesReady: true, pairings: [NUC], machinesView: { machine: NUC.fp }, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } }}>
      <div style={{ maxWidth: 640 }}><MachineList /></div>
    </SeededRoom>
  ),
};
