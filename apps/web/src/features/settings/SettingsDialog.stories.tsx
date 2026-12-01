import type { Meta, StoryObj } from "@storybook/react-vite";
import { useContext, useEffect, useState, type CSSProperties } from "react";
import { SettingsDialog } from "./SettingsDialog";
import { Segmented, Switch } from "@sidevoice/ui/primitives";
import { RoomStoreContext } from "../../state/room-store";
import { voiceFailure } from "./error-message";
import { BASE_FACTS, absent } from "../../journeys/shots";
import { AppHost, Screen, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";

/* Settings: a full page over the room. On a desktop, its header (a back arrow before "Settings") over the sections' nav at the
 * left — each section with its icon, This device as a machine's entry with its service's state, every machine under Machines
 * and Add a machine after them, a warning dot where something needs attention — and the section shown at the right. In the
 * nav, the current section (or machine) sits on one indicator that slides to the next one, and the page crossfades. On a
 * phone (under 768px) a menu of the sections, each a row with its line of how it stands, and each section a page of its own
 * under it, the header's arrow going back to the menu. What fails says so under the header. There is no Save.
 *
 * Each story is the real dialog on a room seeded the way the journeys' storyboard seeds it (a device paired with the NUC, in a
 * call), opened at a section, drawn in a screen-sized box that holds the full page (catalogue-kit Screen). Opened in place
 * rather than as a modal, so the catalogue stays usable around it; the runtime, which opens and closes it, is not here, so the
 * back arrow does nothing. Some sections show only where they apply: Shortcuts where there is a keyboard, Permissions where
 * there is something to ask, and This device, Floating card, Updates and Crash reports in the desktop app (the "In the app"
 * stories stand one in). Developer options (a nightly with developer mode on, English only) are not drawn here. What a setting
 * changes applies as in the app: Appearance repaints the whole catalogue page and is remembered in this browser (the toolbar's
 * Theme sets it back), and the call's preferences are kept in this browser. */

const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const THIS = { fp: "fp-local", host: "MacBook", urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false, local: true };
const NUC = (BASE_FACTS.pairings as Record<string, unknown>[])[0];
/** The desktop app: this computer runs its service and is one of the machines, beside the NUC. */
const IN_APP = { inApp: true, localHostAvailable: true, localHostStatus: RUNNING, pairings: [THIS, NUC],
  machineLinks: { [THIS.fp]: { reach: "ok", via: "node" }, [NUC.fp as string]: { reach: "ok", via: "node" } } };
const noop = () => undefined;
const later = () => Promise.resolve(undefined);
/** The desktop app as the catalogue stands it in, with its floating card, its updater (up to date, or `update` found), the way it
 *  lowers or pauses other apps' sound during a call (lowering them, allowed to; the system's audio recording not asked yet),
 *  and its reset (the danger zone). */
const app = ({ update = "idle" }: { update?: "idle" | "available" } = {}) => ({ ...desktopApp(),
  reset: { deleteAll: async () => ({ state: "needs-restart", service: "removed", agents: {}, failed: [], pending: [] }), resetReport: async () => null },
  mediaDuck: { get: async () => MEDIA_DUCK, set: async (mode: string) => ({ ...MEDIA_DUCK, mode }), setLevel: async (level: string) => ({ ...MEDIA_DUCK, level }),
    allow: async () => MEDIA_DUCK, openSettings: async () => MEDIA_DUCK },
  callControls: { settings: async () => ({ alwaysShown: false, corner: "tr", moved: true }), setAlwaysShown: async (alwaysShown: boolean) => ({ alwaysShown }),
    setCorner: async (corner: string) => ({ corner }), resetPlace: later, preview: noop },
  updater: { status: async () => updaterStatus(update), settings: async () => ({ mode: update === "available" ? "manual" : "automatic" }), setMode: async (mode: string) => ({ mode }), subscribe: () => noop,
    check: async () => updaterStatus(update), download: async () => updaterStatus(update), cancel: later, restart: later } });
const MEDIA_DUCK = { mode: "lower", level: "half", lower: "per-app", pause: "media-controls", access: "granted", capture: "undetermined" };
const updaterStatus = (update: "idle" | "available") => update === "available" ? { state: "available", version: "0.36.0" } : { state: "idle" };


/** Settings opened at `section` (`level` "list": a phone's menu), on the room's facts and the journeys' base; `playing`: it
 *  walks its sections by itself (the nav's indicator to watch), a step every `every` ms. */
function Opened({ section, level = "page", facts = {}, playing = false, every }: { section: string; level?: "page" | "list"; facts?: Record<string, unknown>; playing?: boolean; every?: number }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // Open as an attribute, not show(): show() would focus it and scroll the overview board to it. Settings sees it open all the same.
  useEffect(() => { box?.querySelector<HTMLDialogElement>("dialog#language-settings")?.setAttribute("open", ""); }, [box]);
  return <Screen><div ref={setBox} style={{ height: "100%" }}>
    <SeededRoom facts={{ ...BASE_FACTS, settingsSection: section, settingsLevel: level, ...facts }}><SettingsDialog />{playing && <Walk every={every} />}</SeededRoom>
  </div></Screen>;
}

/** The sections in turn, far and near, a machine under Machines among them, while it is drawn. */
function Walk({ every = 1400 }: { every?: number }) {
  const store = useContext(RoomStoreContext);
  useEffect(() => {
    const steps: [string, string | null][] = [["advanced", null], ["general", null], ["voice", null], ["machines", null], ["machines", "fp-nuc"], ["call", null], ["transcription", null]];
    let step = 0;
    const timer = window.setInterval(() => {
      step = (step + 1) % steps.length;
      store?.patch({ settingsSection: steps[step][0], machinesView: { machine: steps[step][1] } });
    }, every);
    return () => window.clearInterval(timer);
  }, [store, every]);
  return null;
}

interface Args { section: string }

const meta = {
  title: "Product/Settings/SettingsDialog",
  component: SettingsDialog,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 1024 } },
  argTypes: { section: { control: "select", options: ["general", "transcription", "voice", "call", "permissions", "shortcuts", "providers", "machines", "advanced"] } },
  render: ({ section }) => <Opened section={section} />,
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** General: appearance, this device's name, the interface's language. */
export const General: Story = { args: { section: "general" } };
/** Transcription: where it runs and its model, prepared in place. */
export const Transcription: Story = { args: { section: "transcription" } };
/** Voice: where it runs, its model and its voice. */
export const Voice: Story = { args: { section: "voice" } };
/** Call: the microphone and the speaker, when your turn ends, the sound while the agent works, the screen. */
export const Call: Story = { args: { section: "call" } };
/** Permissions: what the call needs this device to allow. */
export const Permissions: Story = { args: { section: "permissions" } };
/** Shortcuts: the keys inside Sidevoice (where there is a keyboard). */
export const Shortcuts: Story = { args: { section: "shortcuts" } };
/** Providers: the keys kept for the remote providers, and the ones to add. */
export const Providers: Story = { args: { section: "providers" } };
/** Machines: the paired machines, each with its state, and Add a machine. */
export const Machines: Story = { args: { section: "machines" } };
/** Advanced: when models unload, the downloaded models, resetting this device's settings and its build (the danger zone is the
 *  desktop app's: "In the app · Advanced"). */
export const Advanced: Story = { args: { section: "advanced" } };

/** A machine under Machines shown: the indicator on its indented sub-entry, shorter than a section's. */
export const MachinePage: Story = { name: "Machines · a machine", args: { section: "machines" }, render: ({ section }) => <Opened section={section} facts={{ machinesView: { machine: "fp-nuc" } }} /> };

/* The nav's indicator, three ways (Decision for the human). Press a section, or Play to let it walk the sections by itself.
 * A: an accent-soft pill with its accent mark at the inline start (per-component §25; the default). B: the mark alone, a
 * little taller. C: a raised white pill, as Segmented's. Each glides on the snappy spring, its edges one by one: the leading
 * edge first, the trailing one a few ms behind, so the shape stretches toward the entry it goes to, then catches up and
 * settles with the spring's slight bounce; a hop to the next entry takes 240ms, the length of the list 320ms (indicator.ts
 * glide). It resizes into a machine's indented, shorter sub-entry on the way; the page crossfades. The mark: a 3px capsule
 * rounded at both ends, centred, 60% of the pill's height, 4px in from its edge. The controls: Slow motion (five times
 * slower: the stretch and the settle can be followed), Stretch off (both edges together, as before: to compare), the mark's
 * height and its place (Decisions for the human). Under reduced motion, or the toolbar's Motion set to Still, it jumps. */
const INDICATORS = [{ value: "pill", label: "A · Pill + mark" }, { value: "bar", label: "B · Mark" }, { value: "raised", label: "C · Raised pill" }] as const;
const MARK_HEIGHTS = [{ value: "50%", label: "50%" }, { value: "60%", label: "60%" }, { value: "70%", label: "70%" }] as const;
const MARK_PLACES = [{ value: "4px", label: "Inset 4px" }, { value: "0px", label: "On the edge" }] as const;
function IndicatorOptions({ section }: { section: string }) {
  const [shape, setShape] = useState<(typeof INDICATORS)[number]["value"]>("pill");
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [stretch, setStretch] = useState(true);
  const [mark, setMark] = useState<(typeof MARK_HEIGHTS)[number]["value"]>("60%");
  const [place, setPlace] = useState<(typeof MARK_PLACES)[number]["value"]>("4px");
  // Each shape starts at its own mark (B's is taller); the catalogue's knobs (ui/styles/components.css) set only what differs
  // from it, so what is drawn by default is the product's own.
  const ownMark = shape === "bar" ? "70%" : "60%";
  const choose = (next: typeof shape) => { setShape(next); setMark(next === "bar" ? "70%" : "60%"); };
  const knobs = { ...(slow && { "--ui-indicator-slow": 5 }), ...(!stretch && { "--ui-indicator-stretch": 0 }),
    ...(shape !== "raised" && mark !== ownMark && { "--ui-nav-mark": mark }), ...(shape !== "raised" && place !== "4px" && { "--ui-nav-mark-inset": place }) } as CSSProperties;
  return <div style={{ display: "grid", gap: 12 }}>
    <div className="catalogue-row" style={{ padding: "12px 16px 0", flexWrap: "wrap" }}>
      <Segmented size="sm" label="Indicator" value={shape} onChange={choose} items={[...INDICATORS]} />
      <label className="catalogue-row"><Switch checked={playing} onChange={setPlaying} aria-label="Play" />Play</label>
      <label className="catalogue-row"><Switch checked={slow} onChange={setSlow} aria-label="Slow motion" />Slow motion</label>
      <label className="catalogue-row"><Switch checked={stretch} onChange={setStretch} aria-label="Stretch" />Stretch</label>
      {shape !== "raised" && <Segmented size="sm" label="Mark height" value={mark} onChange={setMark} items={[...MARK_HEIGHTS]} />}
      {shape !== "raised" && <Segmented size="sm" label="Mark place" value={place} onChange={setPlace} items={[...MARK_PLACES]} />}
    </div>
    <div data-nav-indicator={shape === "pill" ? undefined : shape} style={knobs}><Opened section={section} playing={playing} every={slow ? 4000 : 1400} /></div>
  </div>;
}
export const NavIndicatorOptions: Story = { name: "Nav indicator options", args: { section: "general" }, render: ({ section }) => <IndicatorOptions section={section} /> };

/** The nav when something needs attention: Transcription's model chosen but not downloaded wears the warning dot. */
export const NavAttention: Story = { args: { section: "transcription" }, render: ({ section }) => <Opened section={section} facts={absent("whisper-base")} /> };

/** What failed while Settings was open: a danger Alert under the header, its raw words behind Details, and its ×. */
export const WithAnError: Story = {
  args: { section: "voice" },
  render: ({ section }) => <Opened section={section} facts={{ settingsError: voiceFailure({ code: "download-failed", message: "fetch failed: ECONNRESET" }, { what: "download" }) }} />,
};

/** In the desktop app: This device as a section of its own, as a machine's entry with its service's state. */
export const InTheAppThisDevice: Story = {
  name: "In the app · This device",
  args: { section: "this-computer" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: the floating card's style, size, corner and controls. */
export const InTheAppFloatingCard: Story = {
  name: "In the app · Floating card",
  args: { section: "floating-card" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: the app's own updates (up to date) and each machine's. */
export const InTheAppUpdates: Story = {
  name: "In the app · Updates",
  args: { section: "updates" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: its next version found, to download (updates set to manual). */
export const InTheAppUpdateAvailable: Story = {
  name: "In the app · Update available",
  args: { section: "updates" },
  render: ({ section }) => <AppHost members={app({ update: "available" })}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: the call's settings with the row for other apps' sound during a call. */
export const InTheAppCall: Story = {
  name: "In the app · Call",
  args: { section: "call" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: the permissions its media handling needs, beside the microphone. */
export const InTheAppPermissions: Story = {
  name: "In the app · Permissions",
  args: { section: "permissions" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: the downloaded models, and the danger zone (reset, delete everything). */
export const InTheAppAdvanced: Story = {
  name: "In the app · Advanced",
  args: { section: "advanced" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};
/** In the desktop app: whether it sends crash reports, what is sent, and the logs. */
export const InTheAppCrashReports: Story = {
  name: "In the app · Crash reports",
  args: { section: "crash-reports" },
  render: ({ section }) => <AppHost members={app()}><Opened section={section} facts={IN_APP} /></AppHost>,
};

/** A phone: the menu of sections, each a row with its icon, its line of how it stands and a chevron. */
export const PhoneMenu: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { catalogue: { width: 0 } },
  args: { section: "general" },
  render: ({ section }) => <Opened section={section} level="list" />,
};
/** A phone: a section's page under the menu, the header's arrow going back to it. */
export const PhonePage: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { catalogue: { width: 0 } },
  args: { section: "call" },
};
