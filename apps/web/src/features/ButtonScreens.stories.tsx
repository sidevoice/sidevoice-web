import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Button, type ButtonVariant } from "../components/ui/Button";
import { DialogSurface } from "../components/ui/Dialog";
import { Field } from "../components/ui/Field";
import { IconButton } from "../components/ui/IconButton";
import { Input } from "../components/ui/Input";
import { ExternalLinkIcon, EyeIcon, LinkIcon, ProviderLogo } from "../components/ui/Icons";
import { translator, type MessageKey } from "../i18n/translator";
import { defaultVoiceSettings } from "../services/voice-settings.js";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import type { DetectedAgent, HostAgentsState, HostDeviceView } from "../state/room-types";
import { PairMachine } from "./pairing/PairMachine";
import { MachineList } from "./room/MachineList";
import { ProviderKeys } from "./settings/ProviderKeys";
import { PRIMARY_OPTIONS, type PrimaryOption } from "./ButtonAudit.options";
import "./settings/settings.css";
import "./ButtonScreens.css";

/* The open primary decision (web#644) on three real screens that have a primary, each drawn once per option side by side
 * (A berenjena, then the data-sv-primary scopes B to F: ButtonAudit.options.ts), light only, every button tagged with its
 * role when the toolbar's Roles is on (catalogue.css, `data-sv-roles`). Each screen is the real component on a
 * room store seeded as the page has it, as its own story seeds it (ProviderKeys, HostAgentRow); the moments a person
 * reaches by pressing (renaming a machine, asked to forget it) are pressed by the story's play. One part is not the
 * component: the key's dialog (ProviderConnect.tsx KeyDialog) is a modal drawn on the page's top layer, outside any
 * column's scope, so it is shown in its frame (DialogSurface, what every Dialog wears) with its own parts and words.
 * The board's captions are the catalogue's, not the product's: they are not in the message catalogues. */

/** What each role is for, in one line, with the button it draws (option A). */
const ROLES: { role: string; variant: ButtonVariant; tone?: "neutral" | "danger"; label: MessageKey; params?: Record<string, string>; linkIcon?: boolean; line: string }[] = [
  { role: "primary", variant: "primary", label: "wizard.continue", line: "The region's one next step: one per dialog, card or setup step." },
  { role: "tonal", variant: "tonal", label: "keys.connect", linkIcon: true, line: "An affirmative action repeated on every row or card: Connect on each provider, each agent." },
  { role: "secondary", variant: "secondary", label: "keys.replace", line: "A supporting action beside the primary, or an alert's one action." },
  { role: "ghost · neutral", variant: "ghost", tone: "neutral", label: "hosts.cancel", line: "Cancel, Close, Back: leaving without doing anything." },
  { role: "ghost · accent", variant: "ghost", label: "hosts.viewLog", line: "A quiet action in place that is not the next step (How do I get a code?)." },
  { role: "ghost · danger", variant: "ghost", tone: "danger", label: "hosts.forget", params: { machine: "NUC" }, line: "The way into something destructive: it only asks, nothing is lost yet." },
  { role: "danger", variant: "danger", label: "hosts.forgetConfirm", line: "Only the step that confirms a destructive action." },
  { role: "link", variant: "link", label: "try.seeAll", line: "Words inside a sentence. No product screen uses it today." },
];

function Legend() {
  const t = translator();
  return (
    <section className="screens-legend" aria-label="Roles">
      <h2>Which button for what</h2>
      {ROLES.map(({ role, variant, tone, label, params, linkIcon, line }) => (
        <figure key={role} className="screens-role">
          <Button variant={variant} tone={tone}>{linkIcon && <LinkIcon />}{t(label, params)}</Button>
          <figcaption><b>{role}</b><p>{line}</p></figcaption>
        </figure>
      ))}
    </section>
  );
}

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

/* ----- The board. */

const SCREENS: { key: string; title: string; note: string; draw: (id: string) => ReactNode }[] = [
  { key: "providers", title: "Settings › Providers, and the dialog a provider's Connect opens",
    note: "Connect is tonal on each provider to add, and primary in the dialog it opens. The dialog is its frame: as a modal it would cover the page in one option only.",
    draw: (id) => <ProvidersScreen id={id} /> },
  { key: "pairing", title: "Connect to a machine (the pairing dialog; the setup's step shows the same form)",
    note: "Connect is the primary; Cancel and the close are ghost neutral; how to get a code is a ghost accent toggle.",
    draw: (id) => <PairingScreen id={id} /> },
  { key: "machine", title: "Settings › a machine's page, renaming it and asked to forget it",
    note: "Save is the rename's primary beside a ghost Cancel; Connect is tonal on each agent; Disconnect, Revoke and Forget are ghost danger entries; Yes, forget is the danger confirm.",
    draw: () => <MachineScreen /> },
];

const COLUMNS = { "--screens-options": PRIMARY_OPTIONS.length } as CSSProperties;
const Option = ({ name, note }: PrimaryOption) => <div className="screens-option"><strong>{name}</strong><span>{note}</span></div>;

const meta = {
  title: "Product/Button screens",
  tags: ["!autodocs"],
  // Light, and the toolbar's primary at A, so each column's scope is the only one in play.
  globals: { theme: "light", primary: "brand" },
  // Six columns of a settings pane's width: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 3400 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three screens with a primary, once per option: what each primary colour does next to the other roles. */
export const Board: Story = {
  name: "Screens × options",
  render: () => (
    <div className="screens">
      <Legend />
      <div className="screens-grid screens-head" style={COLUMNS}>{PRIMARY_OPTIONS.map((option) => <Option key={option.name} {...option} />)}</div>
      {SCREENS.map(({ key, title, note, draw }) => (
        <section key={key} className="screens-row" data-screen={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          <div className="screens-grid" style={COLUMNS}>
            {PRIMARY_OPTIONS.map(({ scope, name }) => (
              <div key={name} className="screens-col" data-sv-primary={scope}>{draw(`screens-${key}-${scope ?? "brand"}`)}</div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
  // The machine's devices as NUC lists them; the rest of the room's actions are not there, so nothing else is asked.
  beforeEach: () => {
    const before = window.sidevoiceActions;
    window.sidevoiceActions = { ...before, machineDevices: async () => DEVICES } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  },
  // In every column, the moments a person reaches by pressing: the machine renamed (Save, Cancel) and Forget asked.
  // Then the focus and the scroll they moved go back, and a press elsewhere closes the hint a click left open.
  play: async ({ canvasElement }) => {
    const machines = canvasElement.querySelectorAll<HTMLElement>("[data-screen=machine] .screens-col");
    machines.forEach((column) => column.querySelector<HTMLButtonElement>(".host-rename-open")?.click());
    await new Promise((resolve) => setTimeout(resolve, 0));
    machines.forEach((column) => column.querySelector<HTMLButtonElement>(".host-forget > .ui-button")?.click());
    await new Promise((resolve) => setTimeout(resolve, 50));
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    // The focus scrolled the last column into view, on whichever box scrolls the page sideways.
    for (let node: HTMLElement | null = canvasElement; node; node = node.parentElement) { node.scrollLeft = 0; node.scrollTop = 0; }
    window.scrollTo(0, 0);
  },
};
