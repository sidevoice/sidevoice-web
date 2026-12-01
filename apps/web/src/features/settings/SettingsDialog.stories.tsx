import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { SettingsDialog } from "./SettingsDialog";
import { voiceFailure } from "./error-message";
import { BASE_FACTS, CATALOGS } from "../../journeys/shots";
import { AppHost, Screen, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";

/* Settings: a full page over the room. On a desktop, its header (a back arrow before "Settings") over the sections' nav at the
 * left — each section with its icon, This device as a machine's entry with its service's state, every machine under Machines
 * and Add a machine after them, a warning dot where something needs attention — and the section shown at the right. On a
 * phone (under 768px) a menu of the sections, each a row with its line of how it stands, and each section a page of its own
 * under it, the header's arrow going back to the menu. What fails says so under the header. There is no Save.
 *
 * Each story is the real dialog on a room seeded the way the journeys' storyboard seeds it (a device paired with the NUC, in a
 * call), opened at a section, drawn in a screen-sized box that holds the full page (catalogue-kit Screen). Opened in place
 * rather than as a modal, so the catalogue stays usable around it; the runtime, which opens and closes it, is not here, so the
 * back arrow does nothing. Some sections show only where they apply: Shortcuts where there is a keyboard, Permissions where
 * there is something to ask, and This device, Floating card, Updates and Crash reports in the desktop app (the "In the app"
 * stories stand one in). Developer options (a nightly with developer mode on, English only) are not drawn here. */

const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const THIS = { fp: "fp-local", host: "MacBook", urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false, local: true };
const NUC = (BASE_FACTS.pairings as Record<string, unknown>[])[0];
/** The desktop app: this computer runs its service and is one of the machines, beside the NUC. */
const IN_APP = { inApp: true, localHostAvailable: true, localHostStatus: RUNNING, pairings: [THIS, NUC],
  machineLinks: { [THIS.fp]: { reach: "ok", via: "node" }, [NUC.fp as string]: { reach: "ok", via: "node" } } };
const noop = () => undefined;
const later = () => Promise.resolve(undefined);
/** The desktop app as the catalogue stands it in, with its floating card and its updater (up to date). */
const app = () => ({ ...desktopApp(),
  callControls: { settings: async () => ({ alwaysShown: false, corner: "tr", moved: true }), setAlwaysShown: async (alwaysShown: boolean) => ({ alwaysShown }),
    setCorner: async (corner: string) => ({ corner }), resetPlace: later, preview: noop },
  updater: { status: async () => ({ state: "idle" }), settings: async () => ({ mode: "automatic" }), setMode: async (mode: string) => ({ mode }), subscribe: () => noop,
    check: async () => ({ state: "idle" }), download: async () => ({ state: "idle" }), cancel: later, restart: later } });

/** The catalogues with this device's transcription model chosen but not downloaded: Transcription waits, and says so. */
const STT_NOT_READY = { voiceCatalogue: { state: "ready", error: "", catalogs: CATALOGS.map((catalog) => ({ ...catalog,
  models: catalog.models.map((model) => model.id !== "whisper-base" ? model : { ...model, installed: false, builds: model.builds?.map((build) => ({ ...build, installed: false })) }) })) } };

/** Settings opened at `section` (`level` "list": a phone's menu), on the room's facts and the journeys' base. */
function Opened({ section, level = "page", facts = {} }: { section: string; level?: "page" | "list"; facts?: Record<string, unknown> }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => { box?.querySelector<HTMLDialogElement>("dialog#language-settings")?.show(); }, [box]);
  return <Screen><div ref={setBox} style={{ height: "100%" }}>
    <SeededRoom facts={{ ...BASE_FACTS, settingsSection: section, settingsLevel: level, ...facts }}><SettingsDialog /></SeededRoom>
  </div></Screen>;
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
/** Advanced: the downloaded models, and the danger zone. */
export const Advanced: Story = { args: { section: "advanced" } };

/** The nav when something needs attention: Transcription's model chosen but not downloaded wears the warning dot. */
export const NavAttention: Story = { args: { section: "transcription" }, render: ({ section }) => <Opened section={section} facts={STT_NOT_READY} /> };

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
/** In the desktop app: the app's own updates and each machine's. */
export const InTheAppUpdates: Story = {
  name: "In the app · Updates",
  args: { section: "updates" },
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
