import { useState, type ReactNode } from "react";
import { Button } from "../components/ui/Button";
import { DialogSurface } from "../components/ui/Dialog";
import { Field } from "../components/ui/Field";
import { IconButton } from "../components/ui/IconButton";
import { Input } from "../components/ui/Input";
import { ExternalLinkIcon, EyeIcon, ProviderLogo } from "../components/ui/Icons";
import { translator } from "../i18n/translator";
import { defaultVoiceSettings } from "../services/voice-settings.js";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import type { DetectedAgent, HostAgentsState, HostDeviceView } from "../state/room-types";
import { PairMachine } from "./pairing/PairMachine";
import { MachineList } from "./room/MachineList";
import { ProviderKeys } from "./settings/ProviderKeys";
import "./settings/settings.css";
import "./ButtonScreens.css";

/* Three real screens that have a primary, for the catalogue's boards that draw them once per option side by side (Product/
 * Button screens: the primary options; Foundations/Palette options: the palette options). Each screen is the real component
 * on a room store seeded as the page has it, as its own story seeds it (ProviderKeys, HostAgentRow); the moments a person
 * reaches by pressing (renaming a machine) are pressed by the board's play (openEveryRename). One part is not the
 * component: the key's dialog (ProviderConnect.tsx KeyDialog) is a modal drawn on the page's top layer, outside any
 * column's scope, so it is shown in its frame (DialogSurface, what every Dialog wears) with its own parts and words.
 * The captions are the catalogue's, not the product's: they are not in the message catalogues. Catalogue-only: nothing in
 * the app imports it. */

/** A store of the room's, seeded once with what the screen reads. */
function Seeded({ facts, children }: { facts: Record<string, unknown>; children: ReactNode }) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(facts as never);
    return store;
  });
  return <RoomStoreContext.Provider value={store}>{children}</RoomStoreContext.Provider>;
}

/* ----- Settings › Providers, and the dialog a provider's Connect opens. */

const catalog = (id: "openai" | "elevenlabs", name: string, code?: string) =>
  ({ id, name, status: { stale: false, ...(code ? { reason: { code } } : {}) }, models: [] });
/** OpenAI's key kept and in use, refused by OpenAI since (Replace key); ElevenLabs to add. */
function providerFacts() {
  const settings = defaultVoiceSettings();
  return {
    inApp: false,
    providerKeys: { openai: true },
    voiceCatalogue: { state: "ready", error: "", catalogs: [catalog("openai", "OpenAI", "credential-rejected"), catalog("elevenlabs", "ElevenLabs")] },
    voiceSettings: { ...settings, stt: { ...settings.stt, catalog: "openai", model: "gpt-4o-transcribe" } },
  };
}

/** KeyDialog's frame for ElevenLabs, a key pasted: its title and mark, the key's field and where the key is kept, then
 *  Cancel and Connect. Its parts as KeyDialog draws them; only the modal around them is left out. */
function KeyDialogFrame({ id }: { id: string }) {
  const t = translator();
  const name = "ElevenLabs";
  return (
    <div className="catalogue-dialog-preview screens-dialog">
      <DialogSurface titleId={`${id}-title`} title={t("keys.connectNamed", { provider: name })} onClose={() => {}}
        leading={<span className="provider-mark" aria-hidden="true"><ProviderLogo provider="elevenlabs" size={18} /></span>}
        footer={<>
          <p className="ui-dialog-reason" role="status" />
          <Button variant="ghost" tone="neutral">{t("hosts.cancel")}</Button>
          <Button variant="primary">{t("keys.connect")}</Button>
        </>}>
        <Field label={t("keys.apiKey")} hint={<span className="provider-key-help">
          <span className="provider-key-where">{t("keys.where.browser")}</span>
          <a className="provider-key-link" href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noreferrer">
            {t("keys.getKey", { provider: name })}<ExternalLinkIcon size={14} /><span className="sr-only">{t("keys.newTab")}</span></a>
        </span>}>
          <div className="provider-key-input">
            <Input id={`${id}-key`} type="password" defaultValue="sk_6f1d0c2b9a8e7f6d5c4b3a2918" placeholder={t("keys.placeholder.new")} autoComplete="off" spellCheck={false} />
            <IconButton size="sm" className="provider-key-reveal" label={t("keys.showKey")} aria-pressed={false}><EyeIcon /></IconButton>
          </div>
        </Field>
      </DialogSurface>
    </div>
  );
}

function ProvidersScreen({ id }: { id: string }) {
  return <>
    <div className="screens-pane"><Seeded facts={providerFacts()}><ProviderKeys /></Seeded></div>
    <KeyDialogFrame id={id} />
  </>;
}

/* ----- Connect to a machine: the pairing dialog (PairingDialog: its surface, Cancel, and the form's Connect beside it). */

function PairingScreen({ id }: { id: string }) {
  const t = translator();
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <div className="catalogue-dialog-preview screens-dialog">
      <DialogSurface titleId={`${id}-title`} title={t("noMachine.connect")} closeLabel={t("noMachine.closePairing")} onClose={() => {}}
        footer={<><Button variant="ghost" tone="neutral">{t("hosts.cancel")}</Button><span ref={setActions} className="pairing-submit" /></>}>
        <Seeded facts={{}}><PairMachine idPrefix={id} submitIn={actions} /></Seeded>
      </DialogSurface>
    </div>
  );
}

/* ----- Settings › a machine's page: NUC, answering, with its agents and the devices paired with it. */

const NUC = { fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const CONNECTOR = "/opt/sidevoice/bin/connector";
/** An agent as the connector reports it (HostAgentRow.stories.tsx): installed, everything doable by the connector. */
const agent = (id: string, label: string, version: string, registration: DetectedAgent["registration"]): DetectedAgent => ({
  id, label, version, present: true, registration, connect: "auto", can: { connect: true, update: true, disconnect: true },
  manual: { connect: [{ command: `${id} mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }], disconnect: [{ command: `${id} mcp remove sidevoice` }] },
});
const AGENTS: HostAgentsState = {
  status: "ready", error: null, busy: {}, actionErrors: {},
  value: { agents: [agent("claude", "Claude Code", "2.0.14", "connected"), agent("codex", "Codex", "0.157.0", "not-connected")],
    scanned_at: new Date(Date.now() - 120_000).toISOString(), custom: { command: `${CONNECTOR} mcp --stdio`, snippet: "" } },
};
/** This device, and a phone paired with NUC a week ago. */
const DEVICES: HostDeviceView[] = [
  { device_id: "d-this", name: "MacBook", kind: "code", current: true, created_at: Date.now() - 30 * 86_400_000, last_seen_at: Date.now() },
  { device_id: "d-pixel", name: "Pixel 9", kind: "code", created_at: Date.now() - 7 * 86_400_000, last_seen_at: Date.now() - 3_600_000 },
];
const machineFacts = () => ({
  pairings: [NUC], machinesAt: Date.now(), machinesReady: true, machinesView: { machine: NUC.fp },
  machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } }, hostAgents: { [NUC.fp]: AGENTS },
});

function MachineScreen() {
  return <div className="screens-pane screens-machine"><Seeded facts={machineFacts()}><MachineList /></Seeded></div>;
}

/** The three screens, each with what its board says of it, and how it draws in a column (`id`: unique per column). */
export const BUTTON_SCREENS: { key: string; title: string; note: string; draw: (id: string) => ReactNode }[] = [
  { key: "providers", title: "Settings › Providers, and the dialog a provider's Connect opens",
    note: "Connect is tonal on each provider to add, and primary in the dialog it opens. The dialog is its frame: as a modal it would cover the page in one option only.",
    draw: (id) => <ProvidersScreen id={id} /> },
  { key: "pairing", title: "Connect to a machine (the pairing dialog; the setup's step shows the same form)",
    note: "Connect is the primary; Cancel and the close are ghost neutral; how to get a code is a ghost accent toggle.",
    draw: (id) => <PairingScreen id={id} /> },
  { key: "machine", title: "Settings › a machine's page, renaming it",
    note: "Save is the rename's primary beside a ghost Cancel; Connect is tonal on each agent; Disconnect, Revoke and Forget are ghost danger entries, each asking in its question (Composites › ConfirmDialog), whose Yes, forget is the danger confirm.",
    draw: () => <MachineScreen /> },
];


/** For a board's beforeEach: the machine's devices as NUC lists them; the rest of the room's actions are not there, so
 *  nothing else is asked. Returns what puts the actions back. */
export function stubMachineDevices() {
  const before = window.sidevoiceActions;
  window.sidevoiceActions = { ...before, machineDevices: async () => DEVICES } as typeof window.sidevoiceActions;
  return () => { window.sidevoiceActions = before; };
}

/** For a board's play: in every column of `canvas`, the moment a person reaches by pressing: the machine renamed (Save,
 *  Cancel). Forget asks in a modal (ConfirmDialog, its own story), never pressed here: one per column would stack. Then the
 *  focus and the scroll it moved go back, and a press elsewhere closes the hint a click left open. */
export async function openEveryRename(canvas: HTMLElement) {
  canvas.querySelectorAll<HTMLElement>("[data-screen=machine] .screens-col").forEach((column) => column.querySelector<HTMLButtonElement>(".host-rename-open")?.click());
  await new Promise((resolve) => setTimeout(resolve, 50));
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  // The focus scrolled the last column into view, on whichever box scrolls the page sideways.
  for (let node: HTMLElement | null = canvas; node; node = node.parentElement) { node.scrollLeft = 0; node.scrollTop = 0; }
  window.scrollTo(0, 0);
}
