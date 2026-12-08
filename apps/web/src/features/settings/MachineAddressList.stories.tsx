import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { MachineAddressList, type AddressCheck, type AddressProblem, type MachineAddressListProps } from "./MachineAddressList";
import { MachineAddresses, problemOf } from "./MachineAddresses";
import type { MessageKey } from "../../i18n/locales/en";
import type { MachineView } from "../../state/room-types";
import { SettingsDialog } from "./SettingsDialog";
import {
  ADDRESS_DUPLICATE, ADDRESS_FULL, ADDRESS_INSECURE, ADDRESS_INVALID, ADDRESS_LAST, ADDRESS_LOOPBACK, ADDRESS_NOT_THIS_MACHINE, ADDRESS_TOO_LONG, PAIRING_HTTP_PRIVATE, pairingError,
} from "../../services/device-pairing.js";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";

/* A machine's addresses (web#657): the picked design — a Group of quiet rows, each address as plain text on the left ("https://"
 * left out, plain http says its own) with what is known of it beside it (a dot and a word), Check, Edit and Remove as three
 * icon buttons always on the right, Add address in the section's head as Pair a device is in Paired devices, editing in the row's
 * place, Remove one press with an Undo line. An address is kept only once the machine proves it answers there as itself: a
 * failed proof is refused under the field (nothing answered as this machine; the machine behind a proxy that does not pass
 * its name on, with the pairing screen's words and nginx's line to copy), never "Save anyway", and nothing is kept unverified.
 *
 * The section is the real component, its words the app's catalogue; the machine behind it is make-believe (below), reached the way the
 * app's is: in the page stories through the app's actions (the page's MachineAddresses), in the specimens through the list's own
 * props. Things to type in the field: an address already listed (duplicate), localhost (loopback), http://example.com (no
 * encryption over the internet), http://192.168.1.30 (asks to go without encryption), other.example (something else answered),
 * proxy.example (the machine, behind a proxy that does not pass the domain on); anything else is kept. */

// ----- the machine behind the mock: it keeps its addresses, proves them by what is typed, and answers Checks after a moment

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const privateHost = (host: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith(".local");
const loopback = (host: string) => host === "localhost" || host.startsWith("127.") || host === "[::1]";
const plainPrivate = (url: string) => { try { const u = new URL(url); return u.protocol === "http:" && privateHost(u.hostname); } catch { return false; } };
const mismatch = (usedHost: string) => Object.assign(pairingError("host-mismatch", "host-mismatch"), { signedHost: "internal.lan", usedHost });

interface Seed {
  addresses: string[];
  lastUrl?: string | null;
  /** The person agreed to plain http to this machine's private addresses (asked once). */
  insecure?: boolean;
  /** What a Check finds at an address; reachable by default (blocked for plain http without consent). */
  results?: Record<string, AddressCheck>;
}
/** What a removal leaves for Undo: the address, its place, whether it answered last. */
type Removed = { url: string; index: number; last: boolean };

/** The make-believe machine, with the app's actions' shapes (they reject with pairing errors). */
class MockMachine {
  addresses: string[];
  lastUrl: string | null;
  insecure: boolean;
  removed: Removed | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  constructor(private seed: Seed) { this.addresses = seed.addresses; this.lastUrl = seed.lastUrl ?? null; this.insecure = !!seed.insecure; }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.version;
  private set(next: Partial<Pick<MockMachine, "addresses" | "lastUrl" | "insecure">>) {
    Object.assign(this, next);
    this.version++;
    this.listeners.forEach((listener) => listener());
  }
  get usable() { return this.addresses.filter((url) => this.insecure || !plainPrivate(url)); }
  async check(url: string): Promise<AddressCheck> {
    await wait(900);
    if (url.includes("proxy")) return { status: "host-mismatch", signedHost: "internal.lan", usedHost: new URL(url).hostname };
    return this.seed.results?.[url] ?? { status: plainPrivate(url) && !this.insecure ? "blocked" : "reachable" };
  }
  async add(text: string, { replacing = null, insecure = false }: { replacing?: string | null; insecure?: boolean } = {}) {
    await wait(700);
    const raw = text.trim();
    if (raw.length > 2048) throw pairingError("x", ADDRESS_TOO_LONG);
    let url: URL;
    try { url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw); } catch { throw pairingError("x", ADDRESS_INVALID); }
    if (!/^https?:$/.test(url.protocol) || !url.hostname || /\s/.test(raw)) throw pairingError("x", ADDRESS_INVALID);
    const host = url.hostname.toLowerCase();
    if (loopback(host)) throw pairingError("x", ADDRESS_LOOPBACK);
    if (url.protocol === "http:" && !privateHost(host)) throw pairingError("x", ADDRESS_INSECURE);
    const base = url.origin;
    const others = this.addresses.filter((each) => each !== replacing);
    if (others.includes(base)) throw pairingError("x", ADDRESS_DUPLICATE);
    if (others.length + 1 > 16) throw pairingError("x", ADDRESS_FULL);
    if (url.protocol === "http:" && !this.insecure && !insecure) throw pairingError("x", PAIRING_HTTP_PRIVATE);
    if (host.includes("proxy")) throw mismatch(host);
    if (host.includes("other")) throw pairingError("x", ADDRESS_NOT_THIS_MACHINE);
    const list = [...this.addresses];
    const at = replacing ? list.indexOf(replacing) : -1;
    if (at >= 0) list.splice(at, 1, base); else list.push(base);
    this.set({ addresses: list, lastUrl: this.lastUrl === replacing ? null : this.lastUrl, insecure: this.insecure || !!insecure });
    return { url: base };
  }
  async remove(url: string): Promise<Removed> {
    await wait(150);
    const usable = this.usable;
    if (usable.length === 1 && usable[0] === url) throw pairingError("x", ADDRESS_LAST);
    const removed = { url, index: this.addresses.indexOf(url), last: this.lastUrl === url };
    this.removed = removed;
    this.set({ addresses: this.addresses.filter((each) => each !== url), lastUrl: this.lastUrl === url ? null : this.lastUrl });
    return removed;
  }
  async restore({ url, index, last }: Removed) {
    await wait(150);
    const list = [...this.addresses];
    list.splice(Math.min(index, list.length), 0, url);
    this.set({ addresses: list, lastUrl: last && !this.lastUrl ? url : this.lastUrl });
  }
}

type ListProps = Pick<MachineAddressListProps, "addresses" | "lastUrl" | "usable" | "count" | "check" | "save" | "remove" | "restore">;
/** The machine as the list takes it: props, which follow it as it changes. */
function useMachine(seed: Seed): ListProps {
  const [machine] = useState(() => new MockMachine(seed));
  useSyncExternalStore(machine.subscribe, machine.snapshot);
  return {
    addresses: machine.addresses, lastUrl: machine.lastUrl, usable: machine.usable, count: machine.addresses.length,
    check: (url) => machine.check(url),
    save: async (text, options) => { try { return await machine.add(text, options); } catch (error) { throw problemOf(error); } },
    remove: async (url) => { try { await machine.remove(url); } catch (error) { throw problemOf(error); } },
    restore: async () => { if (machine.removed) await machine.restore(machine.removed); },
  };
}

// ----- the states

const LAN = "https://192.168.1.20:10829";
const NAME = "https://nuc.example";
const TAILNET = "https://nuc.tail3c2a.ts.net";
const PLAIN = "http://192.168.1.20:8080";
const PROXIED = "https://proxy.example";
const SIXTEEN = [NAME, LAN, TAILNET, ...Array.from({ length: 13 }, (_, i) => `https://10.0.${i + 1}.20:10829`)];
const field = (key: MessageKey): AddressProblem => ({ kind: "field", key });

interface State { id: string; caption: string; seed: Seed; initial?: MachineAddressListProps["initial"] }
const STATES: State[] = [
  { id: "one", caption: "One address (the usual): no Remove — Edit replaces it", seed: { addresses: [NAME], lastUrl: NAME } },
  { id: "several", caption: "Several, the one that answered last marked", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN } },
  { id: "checking", caption: "Checking an address", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN }, initial: { status: { [TAILNET]: { status: "checking" }, [LAN]: { status: "reachable" } } } },
  { id: "results", caption: "What a Check finds: reachable, not reachable, not this machine, not allowed from here",
    seed: { addresses: [LAN, NAME, TAILNET, PLAIN], lastUrl: LAN },
    initial: { status: { [LAN]: { status: "reachable" }, [NAME]: { status: "unreachable" }, [TAILNET]: { status: "impostor" }, [PLAIN]: { status: "blocked" } } } },
  { id: "check-host-mismatch", caption: "A Check that found the machine behind a proxy that does not pass the domain on (host-mismatch): the pairing screen's explanation and fix, not \"not reachable\"",
    seed: { addresses: [NAME, PROXIED], lastUrl: NAME }, initial: { status: { [NAME]: { status: "reachable" }, [PROXIED]: { status: "host-mismatch", signedHost: "internal.lan", usedHost: "proxy.example" } } } },
  { id: "editing", caption: "Editing in place, refused: already listed", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN },
    initial: { editing: TAILNET, draft: "192.168.1.20:10829", problem: field("addresses.duplicate") } },
  { id: "not-this-machine", caption: "Adding, refused: nothing answered as this machine", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "other.example", problem: field("addresses.notThisMachine") } },
  { id: "host-mismatch", caption: "Adding, refused: the machine answered under another name (host-mismatch), with the fix to copy", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "mac.proxy.example", problem: { kind: "hostMismatch", host: "internal.lan", address: "mac.proxy.example" } } },
  { id: "consent", caption: "Adding plain http to a private address: asked once", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "http://192.168.1.30:8080", problem: { kind: "httpPrivate" } } },
  { id: "cap", caption: "At the cap of 16: Add address blocked, and why", seed: { addresses: SIXTEEN, lastUrl: LAN } },
  { id: "last-usable", caption: "The last address that works: its Remove blocked, and why (the other is plain http, not agreed to)",
    seed: { addresses: [NAME, PLAIN], lastUrl: NAME }, initial: { status: { [PLAIN]: { status: "blocked" } } } },
  { id: "removed", caption: "Just removed: one press, and Undo", seed: { addresses: [NAME, LAN], lastUrl: LAN }, initial: { removed: TAILNET } },
];
const STATE = Object.fromEntries(STATES.map((state) => [state.id, state])) as Record<string, State>;

// ----- frames

const caption: CSSProperties = { margin: "0 0 6px", font: "600 12px/16px system-ui, sans-serif", color: "var(--sv-text-muted)" };
const pane: CSSProperties = { boxSizing: "border-box", padding: 16, borderRadius: 12, background: "var(--sv-bg)", boxShadow: "0 0 0 1px var(--sv-hairline)" };

/** One state of the section, in a frame the desktop pane's width, or a phone's. */
function Specimen({ state, phone = false }: { state: State; phone?: boolean }) {
  const machine = useMachine(state.seed);
  return (
    <div style={{ ...pane, width: phone ? 360 : 640 }}>
      <MachineAddressList machine="NUC" {...machine} initial={state.initial} />
    </div>
  );
}

/** A state on a desktop (the settings pane's width) and on a phone, side by side. */
function StateStory({ id }: { id: string }) {
  const state = STATE[id];
  return (
    <div>
      <p style={caption}>{state.caption}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div><p style={caption}>Desktop</p><Specimen state={state} /></div>
        <div><p style={caption}>Phone</p><Specimen state={state} phone /></div>
      </div>
    </div>
  );
}

/** Every state, a row each: desktop and phone. */
function Board() {
  return (
    <div style={{ display: "grid", gap: 28 }}>
      {STATES.map((state) => (
        <section key={state.id} data-state={state.id}>
          <p style={caption}>{state.caption}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
            <Specimen state={state} />
            <Specimen state={state} phone />
          </div>
        </section>
      ))}
    </div>
  );
}

/** The app's actions, answered by the make-believe machine, for as long as `machine` is on the page. */
function useAppActions(machine: MockMachine) {
  useEffect(() => {
    const before = window.sidevoiceActions;
    window.sidevoiceActions = {
      ...before,
      addMachineAddress: (_fp: string, text: string, options?: { replacing?: string | null; insecure?: boolean }) => machine.add(text, options),
      removeMachineAddress: (_fp: string, url: string) => machine.remove(url),
      restoreMachineAddress: (_fp: string, entry: Removed) => machine.restore(entry),
      checkMachineAddress: (_fp: string, url: string) => machine.check(url),
    } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  }, [machine]);
}

const NUC_PAIRING = { fp: "fp-nuc", host: "NUC", device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };

/** The real Settings page opened at the NUC's page: its Addresses section is the page's own (MachineAddresses), the machine behind it
 *  this story's, reached through the app's actions and shown to the room's store as the app would. */
function InThePage({ phone = false }: { phone?: boolean }) {
  const [machine] = useState(() => new MockMachine(STATE.several.seed));
  const summary = () => ({ ...NUC_PAIRING, urls: machine.usable, addresses: machine.addresses, last_url: machine.lastUrl ?? undefined, address_count: machine.addresses.length });
  const stores = useSeededStores({ ...BASE_FACTS, pairings: [summary()], settingsSection: "machines", settingsLevel: "page", machinesView: { machine: "fp-nuc" } });
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => machine.subscribe(() => stores.store.patch({ pairings: [summary()] } as never)), [machine, stores]);
  useAppActions(machine);
  // Open as an attribute, not show(), as Settings' own stories do: show() would take focus and scroll the page to it.
  useEffect(() => { box?.querySelector<HTMLDialogElement>("dialog#language-settings")?.setAttribute("open", ""); }, [box]);
  return (
    <div style={{ height: "100vh", padding: phone ? 0 : 12, boxSizing: "border-box" }}>
      <Screen height="100%"><div ref={setBox} style={{ height: "100%" }}>
        <RoomStoreContext.Provider value={stores.store}><CallLayoutContext.Provider value={stores.layout}><SettingsDialog /></CallLayoutContext.Provider></RoomStoreContext.Provider>
      </div></Screen>
    </div>
  );
}

const meta = {
  title: "Product/Settings/Machine addresses",
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const page = (phone = false): Story => ({
  parameters: { layout: "fullscreen", catalogue: { width: phone ? 0 : 1024 } },
  ...(phone ? { globals: { viewport: { value: "mobile2", isRotated: false } } } : {}),
  render: () => <InThePage phone={phone} />,
});
const states = (id: string): Story => ({ render: () => <StateStory id={id} /> });

/** The machine's page in Settings, with its Addresses section (the machine behind it is make-believe: try Check, Edit, Remove and Undo, Add address). */
export const InThePageDesktop: Story = { name: "In the page", ...page() };
/** The machine's page on a phone. */
export const PhoneInThePage: Story = { name: "Phone — in the page", ...page(true) };

/** Every state, desktop and phone. */
export const States: Story = { name: "States board", render: () => <Board /> };
/** The board in the dark theme. */
export const StatesDark: Story = { name: "States board · dark", globals: { theme: "dark" }, render: () => <Board /> };

export const OneAddress: Story = states("one");
export const Several: Story = states("several");
export const Checking: Story = states("checking");
export const CheckResults: Story = states("results");
export const CheckHostMismatch: Story = states("check-host-mismatch");
export const EditingWithAnError: Story = states("editing");
export const RefusedNotThisMachine: Story = states("not-this-machine");
export const RefusedHostMismatch: Story = states("host-mismatch");
export const ConsentPlainHttp: Story = states("consent");
export const AtTheCap: Story = states("cap");
export const LastUsableAddress: Story = states("last-usable");
export const JustRemoved: Story = states("removed");

/** The section alone as the app draws it (MachineAddresses, its wiring included), on the make-believe machine, to try by hand: add, edit,
 *  check, remove, undo (see the file's head for what to type). */
export const Playground: Story = { render: () => <Try /> };
function Try() {
  const [machine] = useState(() => new MockMachine({ ...STATE.several.seed, addresses: [...STATE.several.seed.addresses, PROXIED] }));
  useSyncExternalStore(machine.subscribe, machine.snapshot);
  useAppActions(machine);
  const view: MachineView = { id: "fp-nuc", pairingId: "fp-nuc", host: "NUC", revoked: false, reach: "direct", state: "connected",
    addresses: machine.addresses, lastUrl: machine.lastUrl, urls: machine.usable, addressCount: machine.addresses.length };
  return <div style={{ ...pane, width: 640 }}><MachineAddresses machine={view} name="NUC" /></div>;
}
