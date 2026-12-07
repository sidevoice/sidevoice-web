import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Segmented } from "@sidevoice/ui/primitives";
import { ADDRESS_LIST_VARIANTS, MachineAddressList, type AddressCheck, type AddressListVariant, type AddressProblem, type AddressWord, type MachineAddressListProps, type Say } from "./MachineAddressList";
import { SettingsDialog } from "./SettingsDialog";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, SeededRoom } from "../../journeys/catalogue-kit";

/* A machine's addresses, design round 2 (sidevoice-web#657's three were turned down: "ugly, not intuitive, much cleaner").
 * The operator's direction: the addresses as chips on the left, Check, Edit and Remove on the right, and removing one press
 * away, never inside a dialog. So all three variants share one base — a Group of quiet rows (ListRow), each address an
 * outline Badge with what is known of it on a small line under it, Add address in the section's head as Pair a device is in
 * Paired devices, editing in the row's place — and differ only in how the actions are shown:
 *   1 · reveal  icon buttons that appear while the row is pointed at or the keyboard is in it, always on a touch screen;
 *   2 · icons   the same icon buttons, always there;
 *   3 · menu    one ⋯ per row (the conversation rows' options) holding Check, Edit and Remove.
 * An address is kept only once the machine proves it answers there as itself (operator, 2026-12-07): a failed proof is a
 * refusal under the field, never "Save anyway", and nothing is ever kept unverified.
 *
 * Mock only: the section is the real component (MachineAddressList, drawn from the components module alone), its words this
 * file's English (the app reads them from its catalogues, `addresses.*`), and the machine behind it is make-believe (below).
 * In the page stories it is placed under the service's card of the real Settings page, where #657 puts it. Things to type in
 * the field: an address already listed (duplicate), localhost (loopback), http://example.com (no encryption over the
 * internet), http://192.168.1.30 (asks to go without encryption), other.example (something else answered), proxy.example
 * (a proxy that does not pass the domain on, with nginx's line to copy); anything else is kept. */

/** The section's English: #657's `addresses.*` copy where it has it (the pairing form's for addressInvalid, addressInsecure
 *  and httpBlocked; hosts.cancel), and the words new in this round marked so. */
const WORDS: Record<AddressWord, string> = {
  title: "Addresses",
  hint: "Where this device reaches {machine}. All of them are tried; the one that answered last goes first. The list is kept on this device only.",
  add: "Add address",
  field: "Address",
  placeholder: "192.168.1.20 or mac.example",
  fieldHint: "An IP or a name. Write http:// or https:// to say which; without one, https is tried first.",
  save: "Save",
  cancel: "Cancel",
  answeredLast: "Answered last",
  reachable: "Reachable",
  unreachable: "Not reachable",
  impostor: "Did not answer as this machine",
  blocked: "Not allowed from here",
  checking: "Checking…",
  check: "Check",
  checkNamed: "Check {address}",
  edit: "Edit",
  editNamed: "Edit {address}",
  remove: "Remove",
  removeNamed: "Remove {address}",
  // New: the ⋯'s name (menu), as the conversation rows' "Options for {title}".
  options: "Options for {address}",
  // New: what Remove did, and the way back.
  removed: "Removed {address}.",
  undo: "Undo",
  // Reworded: said on the row whose Remove it blocks.
  lastOne: "The only address that works now: add another before removing it.",
  full: "A machine can keep up to 16 addresses. Remove one to add another.",
  failed: "The address could not be saved.",
  httpPrivate: "This machine answers at this address without encryption. Anyone on this network could read this device's access token.",
  agree: "Use it without encryption",
  // New: the refusals of a failed proof (the second, its copy until feat/identity-host-binding gives its own).
  notThisMachine: "Nothing at this address answered as this machine. Check the address, or that Sidevoice runs there.",
  hostMismatch: "This machine answers there, but your proxy is not passing the domain on, so it can't prove itself. In nginx, add this line where it forwards to the machine:",
  hostMismatchFix: "Copy the nginx line",
  duplicate: "That address is already in the list.",
  loopback: "That address only works on the machine itself. Use one this device can reach it by.",
  tooLong: "That address is too long (2048 characters at most).",
  addressInvalid: "That is not an address. Write the machine's IP or name, like 192.168.1.20 or mac.example.",
  addressInsecure: "Unencrypted http:// is only for addresses on a private network. Over the internet, https is required: write this one with https://.",
  httpBlocked: "This page is secure (https) and the browser won't let it connect over http. Use the desktop app or an https address.",
};
const say: Say = (word, vars = {}) => WORDS[word].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));

const RATIONALE: Record<AddressListVariant, { name: string; why: string }> = {
  reveal: { name: "1 · Revealed on hover",
    why: "The calmest list: at rest only the addresses and what is known of them; Check, Edit and Remove appear where the pointer or the keyboard is, and always on a touch screen. Remove is one press. Cost: on a desktop, nothing says the actions are there until a row is pointed at." },
  icons: { name: "2 · Icon buttons",
    why: "Everything in sight: three small icon buttons on every row, each named in its tooltip, Remove last in red. Nothing to discover, Remove one press; the price is a busier column of icons and less room for the address on a phone." },
  menu: { name: "3 · ⋯ menu",
    why: "One quiet ⋯ per row, as the conversation rows have, holding Check, Edit and, after a hairline, Remove in red. The cleanest row and the most room for the address on a phone; Remove becomes two presses (no dialog, no question)." },
};

// ----- the machine behind the mock: it keeps its addresses, proves them by what is typed, and answers Checks after a moment

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const field = (word: AddressWord): AddressProblem => ({ kind: "field", word });
const privateHost = (host: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith(".local");
const loopback = (host: string) => host === "localhost" || host.startsWith("127.") || host === "[::1]";
const plainPrivate = (url: string) => { try { const u = new URL(url); return u.protocol === "http:" && privateHost(u.hostname); } catch { return false; } };

interface Seed {
  addresses: string[];
  lastUrl?: string | null;
  /** The person agreed to plain http to this machine's private addresses (asked once). */
  insecure?: boolean;
  /** What a Check finds at an address; reachable by default (blocked for plain http without consent). */
  results?: Record<string, AddressCheck>;
}

/** The make-believe machine: the props MachineAddressList takes for it. */
function useMachine(seed: Seed): Pick<MachineAddressListProps, "addresses" | "lastUrl" | "usable" | "check" | "save" | "remove" | "restore"> {
  const [state, setState] = useState({ addresses: seed.addresses, lastUrl: seed.lastUrl ?? null, insecure: !!seed.insecure });
  const gone = useRef(new Map<string, number>());
  const usable = state.addresses.filter((url) => state.insecure || !plainPrivate(url));
  return {
    addresses: state.addresses, lastUrl: state.lastUrl, usable,
    check: async (url) => { await wait(900); return seed.results?.[url] ?? (plainPrivate(url) && !state.insecure ? "blocked" : "reachable"); },
    save: async (text, { replacing, insecure }) => {
      await wait(700);
      const raw = text.trim();
      if (raw.length > 2048) throw field("tooLong");
      let url: URL;
      try { url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw); } catch { throw field("addressInvalid"); }
      if (!/^https?:$/.test(url.protocol) || !url.hostname || /\s/.test(raw)) throw field("addressInvalid");
      const host = url.hostname.toLowerCase();
      if (loopback(host)) throw field("loopback");
      if (url.protocol === "http:" && !privateHost(host)) throw field("addressInsecure");
      const base = url.origin;
      const others = state.addresses.filter((each) => each !== replacing);
      if (others.includes(base)) throw field("duplicate");
      if (others.length + 1 > 16) throw field("full");
      if (url.protocol === "http:" && !state.insecure && !insecure) throw { kind: "httpPrivate" } satisfies AddressProblem;
      if (host.includes("proxy")) throw { kind: "hostMismatch" } satisfies AddressProblem;
      if (host.includes("other")) throw field("notThisMachine");
      setState((now) => {
        const list = [...now.addresses];
        const at = replacing ? list.indexOf(replacing) : -1;
        if (at >= 0) list.splice(at, 1, base); else list.push(base);
        return { addresses: list, lastUrl: now.lastUrl === replacing ? null : now.lastUrl, insecure: now.insecure || !!insecure };
      });
      return { url: base };
    },
    remove: async (url) => {
      await wait(150);
      if (usable.length === 1 && usable[0] === url) throw field("lastOne");
      gone.current.set(url, state.addresses.indexOf(url));
      setState((now) => ({ ...now, addresses: now.addresses.filter((each) => each !== url), lastUrl: now.lastUrl === url ? null : now.lastUrl }));
    },
    restore: async (url) => {
      await wait(150);
      setState((now) => { const list = [...now.addresses]; list.splice(gone.current.get(url) ?? list.length, 0, url); return { ...now, addresses: list }; });
    },
  };
}

// ----- the states

const LAN = "https://192.168.1.20:10829";
const NAME = "https://nuc.example";
const TAILNET = "https://nuc.tail3c2a.ts.net";
const PLAIN = "http://192.168.1.20:8080";
const SIXTEEN = [NAME, LAN, TAILNET, ...Array.from({ length: 13 }, (_, i) => `https://10.0.${i + 1}.20:10829`)];

interface State { id: string; caption: string; seed: Seed; initial?: MachineAddressListProps["initial"]; pointed?: string }
const STATES: State[] = [
  { id: "one", caption: "One address (the usual): no Remove — Edit replaces it", seed: { addresses: [NAME], lastUrl: NAME } },
  { id: "several", caption: "Several, the one that answered last marked", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN } },
  { id: "pointed", caption: "Pointer over a row (reveal shows its actions)", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN }, pointed: TAILNET },
  { id: "checking", caption: "Checking an address", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN }, initial: { status: { [TAILNET]: "checking", [LAN]: "reachable" } } },
  { id: "results", caption: "What a Check finds: reachable, not reachable, not this machine, not allowed from here",
    seed: { addresses: [LAN, NAME, TAILNET, PLAIN], lastUrl: LAN },
    initial: { status: { [LAN]: "reachable", [NAME]: "unreachable", [TAILNET]: "impostor", [PLAIN]: "blocked" } } },
  { id: "editing", caption: "Editing in place, refused: already listed", seed: { addresses: [NAME, LAN, TAILNET], lastUrl: LAN },
    initial: { editing: TAILNET, draft: "192.168.1.20:10829", problem: field("duplicate") } },
  { id: "not-this-machine", caption: "Adding, refused: nothing answered as this machine", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "other.example", problem: field("notThisMachine") } },
  { id: "host-mismatch", caption: "Adding, refused: the proxy is not passing the domain (host-mismatch), with its fix to copy", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "mac.proxy.example", problem: { kind: "hostMismatch" } } },
  { id: "consent", caption: "Adding plain http to a private address: asked once", seed: { addresses: [NAME, LAN], lastUrl: LAN },
    initial: { editing: "new", draft: "http://192.168.1.30:8080", problem: { kind: "httpPrivate" } } },
  { id: "cap", caption: "At the cap of 16: Add address blocked, and why", seed: { addresses: SIXTEEN, lastUrl: LAN } },
  { id: "last-usable", caption: "The last address that works: its Remove blocked, and why (the other is plain http, not agreed to)",
    seed: { addresses: [NAME, PLAIN], lastUrl: NAME }, initial: { status: { [PLAIN]: "blocked" } }, pointed: NAME },
  { id: "removed", caption: "Just removed: one press, and Undo", seed: { addresses: [NAME, LAN], lastUrl: LAN }, initial: { removed: TAILNET } },
];
const STATE = Object.fromEntries(STATES.map((state) => [state.id, state])) as Record<string, State>;

// ----- frames

const caption: CSSProperties = { margin: "0 0 6px", font: "600 12px/16px system-ui, sans-serif", color: "var(--sv-text-muted)" };
const pane: CSSProperties = { boxSizing: "border-box", padding: 16, borderRadius: 12, background: "var(--sv-bg)", boxShadow: "0 0 0 1px var(--sv-hairline)" };

/** One state of the section, in a frame `width` wide: the desktop pane's, or a phone's (whose actions show as on a touch screen). */
function Specimen({ state, variant, phone = false }: { state: State; variant: AddressListVariant; phone?: boolean }) {
  const machine = useMachine(state.seed);
  return (
    <div style={{ ...pane, width: phone ? 360 : 640 }}>
      <MachineAddressList key={variant} variant={variant} machine="NUC" say={say} {...machine} count={machine.addresses.length}
        initial={state.initial} touch={phone} pointed={phone ? undefined : state.pointed} />
    </div>
  );
}

/** The variant switch (a Segmented of the catalogue) and its rationale. */
function VariantHead({ variant, onChange }: { variant: AddressListVariant; onChange: (variant: AddressListVariant) => void }) {
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 1020, marginBottom: 16 }}>
      <Segmented label="Variant" value={variant} onChange={onChange} items={ADDRESS_LIST_VARIANTS.map((value) => ({ value, label: RATIONALE[value].name }))} />
      <p style={{ margin: 0, font: "13px/18px system-ui, sans-serif", color: "var(--sv-text-muted)" }}>{RATIONALE[variant].why}</p>
    </div>
  );
}

/** A state on a desktop (the settings pane's width) and on a phone, side by side. */
function StateStory({ id, variant: chosen }: { id: string; variant: AddressListVariant }) {
  const [variant, setVariant] = useState(chosen);
  useEffect(() => setVariant(chosen), [chosen]);
  const state = STATE[id];
  return (
    <div>
      <VariantHead variant={variant} onChange={setVariant} />
      <p style={caption}>{state.caption}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div><p style={caption}>Desktop</p><Specimen key={variant + "-d"} state={state} variant={variant} /></div>
        <div><p style={caption}>Phone (touch)</p><Specimen key={variant + "-p"} state={state} variant={variant} phone /></div>
      </div>
    </div>
  );
}

/** Every state, a row each: desktop and phone. */
function Board({ variant: chosen }: { variant: AddressListVariant }) {
  const [variant, setVariant] = useState(chosen);
  useEffect(() => setVariant(chosen), [chosen]);
  return (
    <div>
      <VariantHead variant={variant} onChange={setVariant} />
      <div style={{ display: "grid", gap: 28 }}>
        {STATES.map((state) => (
          <section key={state.id} data-state={state.id}>
            <p style={caption}>{state.caption}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
              <Specimen key={variant + "-d"} state={state} variant={variant} />
              <Specimen key={variant + "-p"} state={state} variant={variant} phone />
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** The real Settings page opened at the NUC's page, with the section placed under its service's card (where #657 puts it). */
function InThePage({ variant: chosen, phone = false }: { variant: AddressListVariant; phone?: boolean }) {
  const [variant, setVariant] = useState(chosen);
  useEffect(() => setVariant(chosen), [chosen]);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const machine = useMachine(STATE.several.seed);
  // Open as an attribute, not show(), as Settings' own stories do: show() would take focus and scroll the page to it.
  useEffect(() => { box?.querySelector<HTMLDialogElement>("dialog#language-settings")?.setAttribute("open", ""); }, [box]);
  useEffect(() => {
    if (!box) return;
    let made: HTMLElement | null = null;
    const place = () => {
      if (made?.isConnected) return;
      const service = box.querySelector(".host-detail > .host-section[aria-labelledby^='host-status-']");
      if (!service) return;
      made = document.createElement("section");
      made.className = "host-section";
      service.after(made);
      setSlot(made);
    };
    const watch = new MutationObserver(place);
    watch.observe(box, { childList: true, subtree: true });
    place();
    return () => { watch.disconnect(); made?.remove(); };
  }, [box]);
  return (
    <div style={{ display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", height: "100vh", padding: phone ? 0 : 12, boxSizing: "border-box" }}>
      {phone ? <div style={{ padding: "8px 12px 0" }}><VariantHead variant={variant} onChange={setVariant} /></div> : <VariantHead variant={variant} onChange={setVariant} />}
      <Screen height="100%"><div ref={setBox} style={{ height: "100%" }}>
        <SeededRoom facts={{ ...BASE_FACTS, settingsSection: "machines", settingsLevel: "page", machinesView: { machine: "fp-nuc" } }}><SettingsDialog /></SeededRoom>
      </div></Screen>
      {slot && createPortal(<MachineAddressList key={variant} variant={variant} machine="NUC" say={say} {...machine} count={machine.addresses.length} />, slot)}
    </div>
  );
}

interface Args { variant: AddressListVariant }

const meta = {
  title: "Product/Settings/Machine addresses",
  tags: ["!autodocs"],
  args: { variant: "reveal" },
  argTypes: { variant: { control: "inline-radio", options: [...ADDRESS_LIST_VARIANTS] } },
  parameters: { layout: "padded" },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<Args>;

const page = (phone = false): Partial<Story> => ({
  parameters: { layout: "fullscreen", catalogue: { width: phone ? 0 : 1024 } },
  ...(phone ? { globals: { viewport: { value: "mobile2", isRotated: false } } } : {}),
  render: ({ variant }) => <InThePage variant={variant} phone={phone} />,
});
const states = (id: string): Partial<Story> => ({ render: ({ variant }) => <StateStory id={id} variant={variant} /> });
const describe = (text: string) => ({ docs: { description: { story: text } } });

/** 1 · Revealed on hover, on the machine's page. */
export const RevealInThePage: Story = { name: "1 · Reveal — in the page", args: { variant: "reveal" }, ...page(), parameters: { ...page().parameters, ...describe(RATIONALE.reveal.why) } };
/** 2 · Icon buttons, on the machine's page. */
export const IconsInThePage: Story = { name: "2 · Icons — in the page", args: { variant: "icons" }, ...page(), parameters: { ...page().parameters, ...describe(RATIONALE.icons.why) } };
/** 3 · ⋯ menu, on the machine's page. */
export const MenuInThePage: Story = { name: "3 · Menu — in the page", args: { variant: "menu" }, ...page(), parameters: { ...page().parameters, ...describe(RATIONALE.menu.why) } };
/** The machine's page on a phone (the variant switch above it). */
export const PhoneInThePage: Story = { name: "Phone — in the page", args: { variant: "reveal" }, ...page(true) };

/** Every state, desktop and phone, for the variant chosen above (or in the controls). */
export const States: Story = { name: "States board", render: ({ variant }) => <Board variant={variant} /> };
/** The board in the dark theme. */
export const StatesDark: Story = { name: "States board · dark", globals: { theme: "dark" }, render: ({ variant }) => <Board variant={variant} /> };

export const OneAddress: Story = states("one");
export const Several: Story = states("several");
export const PointerOverARow: Story = states("pointed");
export const Checking: Story = states("checking");
export const CheckResults: Story = states("results");
export const EditingWithAnError: Story = states("editing");
export const RefusedNotThisMachine: Story = states("not-this-machine");
export const RefusedHostMismatch: Story = states("host-mismatch");
export const ConsentPlainHttp: Story = states("consent");
export const AtTheCap: Story = states("cap");
export const LastUsableAddress: Story = states("last-usable");
export const JustRemoved: Story = states("removed");

/** 3 · Menu: a row's ⋯ open — Check, Edit, and Remove after a hairline (here blocked: the only address that works). */
export const MenuOpen: Story = {
  args: { variant: "menu" },
  parameters: { docs: { story: { inline: false, height: "360px" } } },
  render: () => {
    const state = STATE["last-usable"];
    return <div style={{ minHeight: 320 }}><p style={caption}>3 · Menu: a row's ⋯ open (its Remove blocked: the only address that works)</p>
      <MenuSpecimen state={state} /></div>;
  },
};
function MenuSpecimen({ state }: { state: State }) {
  const machine = useMachine(state.seed);
  return <div style={{ ...pane, width: 640 }}><MachineAddressList variant="menu" machine="NUC" say={say} {...machine} initial={state.initial} menuOpen={NAME} /></div>;
}

/** The section alone, with nothing seeded, to try by hand: add, edit, check, remove, undo (see the file's head for what to type). */
export const Playground: Story = {
  render: ({ variant }) => <Try variant={variant} />,
};
function Try({ variant }: { variant: AddressListVariant }) {
  const machine = useMachine(STATE.several.seed);
  return <div style={{ ...pane, width: 640 }}><MachineAddressList key={variant} variant={variant} machine="NUC" say={say} {...machine} count={machine.addresses.length} /></div>;
}

