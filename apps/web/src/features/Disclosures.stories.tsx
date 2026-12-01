import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState, type ReactNode } from "react";
import type { ModelBuild } from "@sidevoice/engine";
import { Alert } from "../components/ui/Alert";
import { DisclosureButton } from "../components/ui/DisclosureButton";
import { DisclosurePanel, useDisclosure } from "../components/ui/DisclosurePanel";
import { ChevronIcon } from "../components/ui/Icons";
import { Snippet } from "../components/ui/Snippet";
import { translator } from "../i18n/translator";
import { AppHost, LogSourcesHost, LogsRoom, desktopApp, drawn } from "../journeys/catalogue-kit";
import type { LocalHostInstallController } from "../services/local-host-install";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import type { DetectedAgent, HostAgentsState } from "../state/room-types";
import { CrashReportsSettings } from "./crash-reports/CrashReportsSettings";
import { PairMachine } from "./pairing/PairMachine";
import { PrepareThisComputer } from "./pairing/PrepareThisComputer";
import { HostAgentsPanel } from "./settings/HostAgentsPanel";
import { ModelRuntime } from "./settings/ModelRuntime";
import type { ModelState } from "./settings/ModelSetup";
import "./settings/settings.css";
import "./settings/model-prepare.css";
import "./crash-reports/crash-reports.css";
import "./pairing/pairing.css";

/* Every disclosure of the app, opened, each in the one panel the design system has for what a disclosure opens
 * (Primitives › DisclosurePanel): a sunken card attached under its trigger, growing open and shutting, the trigger's
 * chevron turning with it. Each is the real component on a room store seeded as the page has it (as its own story seeds
 * it), its disclosures pressed by the story's play, as a person presses them:
 *   Settings › a machine's agents: "I'll do it myself" on a row (its steps by hand), the readiness chip (why it needs
 *     attention) and "Don't see yours? Connect it by hand" (the entry to paste);
 *   the pairing form (Settings › Machines › Add, the setup's step): "Enter the machine address" and "How do I get a code?";
 *   preparing this computer (the setup, Settings › This device): "I'll do it myself";
 *   Settings › Crash reports: "See what is sent" (and "See logs": Product › Crash reports › CrashReportsSettings › Logs open);
 *   Settings › Voice, under a model: "Advanced: how it runs";
 *   a failure's "Details" (its raw text), in an Alert or under a field's error, wherever a failure is said.
 * The catalogue's captions are not the product's: they are not in the message catalogues. */

const meta = {
  title: "Product/Disclosures",
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Presses every trigger `selector` finds that is still shut, in every copy the page draws (light and dark). */
const press = (selector: string) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await drawn(250);
  canvasElement.querySelectorAll<HTMLElement>(selector).forEach((trigger) => { if (trigger.getAttribute("aria-expanded") === "false") trigger.click(); });
  await drawn(400);
};

/** A store of the room's, seeded once with what the place reads. */
function Seeded({ facts, children }: { facts: Record<string, unknown>; children: ReactNode }) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(facts as never);
    return store;
  });
  return <RoomStoreContext.Provider value={store}>{children}</RoomStoreContext.Provider>;
}

const FP = "fp-nuc";
const CONNECTOR = "/opt/sidevoice/bin/connector";
const agent = (changes: Partial<DetectedAgent> & Pick<DetectedAgent, "id" | "label">): DetectedAgent => ({
  version: null, present: true, registration: "not-connected", connect: "auto", can: { connect: true, update: true, disconnect: true }, ...changes,
});
const AGENTS: HostAgentsState = {
  status: "ready", error: null, busy: {}, actionErrors: {},
  value: {
    scanned_at: new Date(Date.now() - 120_000).toISOString(),
    custom: { command: `${CONNECTOR} mcp --stdio`, snippet: JSON.stringify({ mcpServers: { sidevoice: { command: CONNECTOR, args: ["mcp", "--stdio"] } } }) },
    agents: [
      agent({ id: "codex", label: "Codex", version: "0.157.0", manual: { connect: [{ command: `codex mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }], disconnect: [{ command: "codex mcp remove sidevoice" }] } }),
      agent({ id: "cursor", label: "Cursor", version: "1.7.2", registration: "connected",
        readiness: { state: "needs_attention", reasons: [{ code: "cursor.bridge_not_running" }] },
        manual: { disconnect: [{ file: "~/.cursor/mcp.json", snippet: `"sidevoice": { "command": "${CONNECTOR}", "args": ["mcp", "--stdio"] }` }] } }),
    ],
  },
} as HostAgentsState;

/** A machine's agents: Codex's steps by hand, Cursor's readiness, and the way to connect an agent the list doesn't show. */
export const MachineAgents: Story = {
  name: "Settings › a machine's agents",
  render: () => <div style={{ maxWidth: 640 }}><Seeded facts={{ hostAgents: { [FP]: AGENTS } }}><HostAgentsPanel fp={FP} /></Seeded></div>,
  play: press(".host-agent-row[data-registration=not-connected] .ui-disclosure, .host-agent-readiness-toggle, .host-agent-other-link"),
};

/** The pairing form: the machine's address (its quiet link) and how to get a code (its DisclosureButton), both open. */
/** Ids of its own for each copy the catalogue draws (light and dark), so no trigger names the other copy's panel. */
function PairingSpecimen() {
  const id = useId();
  return <div style={{ maxWidth: 520 }}><Seeded facts={{}}><PairMachine idPrefix={"pairing" + id} /></Seeded></div>;
}
export const Pairing: Story = {
  name: "Pairing a machine",
  render: () => <PairingSpecimen />,
  play: press(".pairing-address-link, .pairing-how-toggle"),
};

/** Preparing this computer, where the app installs Sidevoice itself: Prepare, then "I'll do it myself" open — the command
 *  and the wait. The app here also offers the install (`localHost.install`), over the catalogue's desktop app. */
const idle: LocalHostInstallController = { getSnapshot: () => ({ phase: "idle" }), subscribe: () => () => undefined, start: () => false, cancel: async () => false, clear: () => undefined };
function installingApp() {
  const app = desktopApp();
  return { ...app, localHost: { ...(app.localHost as Record<string, unknown>), install: async () => undefined } };
}
function PrepareSpecimen() {
  const id = useId();
  return <div style={{ maxWidth: 520 }}><AppHost members={installingApp()}><PrepareThisComputer id={"prepare" + id} controller={idle} /></AppHost></div>;
}
export const PrepareHere: Story = {
  name: "Preparing this computer",
  render: () => <PrepareSpecimen />,
  play: press(".prepare-here-toggle"),
};

/** Settings › Crash reports: "See what is sent" open, the report's preview the panel's content. */
export const CrashReports: Story = {
  name: "Settings › Crash reports",
  render: () => (
    <div style={{ maxWidth: 760 }}>
      <AppHost members={desktopApp()}><LogsRoom><LogSourcesHost options={{}}><CrashReportsSettings t={translator()} /></LogSourcesHost></LogsRoom></AppHost>
    </div>
  ),
  play: async (context) => {
    await drawn(250);
    context.canvasElement.querySelectorAll(".ui-section").forEach((section) => section.querySelector<HTMLElement>(".crash-disclosure")?.click());
    await drawn(500);
  },
};

const build = (id: string, extra: Partial<ModelBuild> = {}): ModelBuild => ({ id, backend: "sherpa-onnx", precision: "int8", accelerator: "cpu", acceleratorClass: "cpu",
  downloadBytes: 78e6, memoryMb: 210, available: true, reasons: [], installed: false, ...extra } as ModelBuild);
const BUILDS = [build("whisper-base/int8", { installed: true }), build("whisper-base/webgpu", { backend: "transformers-js", precision: "fp16", accelerator: "webgpu", acceleratorClass: "gpu", downloadBytes: 145e6 })];
const RUNTIME = { local: true, model: { builds: BUILDS, recommendedBuild: BUILDS[0].id }, build: BUILDS[0], buildChosen: false } as unknown as ModelState;

/** Under a model, Settings › Voice: "Advanced: how it runs" open — this device, Automatic and each build to choose. */
export const ModelAdvanced: Story = {
  name: "Settings › Voice: how a model runs",
  render: () => <div style={{ maxWidth: 560 }}><Seeded facts={{}}><ModelRuntime task="stt" state={RUNTIME} locked={false} /></Seeded></div>,
  play: press(".model-runtime-toggle"),
};

/** A failure's Details open: the raw text in the panel, under the alert's words. */
export const FailureDetails: Story = {
  name: "A failure's Details",
  render: () => <div style={{ maxWidth: 520 }}>
    <Alert tone="danger" failure={{ text: translator()("pairing.failed"), details: "pair-refused\nThe machine answered 403: device limit reached (8 of 8)" }} />
  </div>,
  play: press(".ui-failure-details .ui-disclosure"),
};

/** Decision for the human: what opens a panel. Every button-like trigger is a DisclosureButton (ghost, its chevron at the
 *  end turning up); two places keep a quiet link of their own (muted, underlined, the same chevron after its words turning
 *  the same way) — the pairing form's "Enter the machine address" and the agents' "Don't see yours? Connect it by hand".
 *  The panel they open is the same. Left as they are (a quiet link); right, as a DisclosureButton. Press them. */
function Triggers() {
  const t = translator();
  const link = useDisclosure();
  const button = useDisclosure();
  const entry = <><p className="muted">{t("agents.other.detail")}</p><Snippet text={`"sidevoice": {\n  "command": "${CONNECTOR}"\n}`} label={t("agents.other.copy")} /></>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))", gap: 32, maxWidth: 880 }}>
      <figure style={{ margin: 0, display: "grid", gap: 12, alignContent: "start" }}>
        <figcaption><strong>Quiet link (as it is)</strong></figcaption>
        <div className="host-agent-other">
          <button type="button" className="host-agent-other-link" aria-expanded={link.open} aria-controls={link.panelProps.id} onClick={link.toggle}>
            {t("agents.other.link")}<ChevronIcon size={14} />
          </button>
          <DisclosurePanel {...link.panelProps}>{entry}</DisclosurePanel>
        </div>
      </figure>
      <figure style={{ margin: 0, display: "grid", gap: 12, alignContent: "start" }}>
        <figcaption><strong>DisclosureButton</strong></figcaption>
        <div style={{ display: "grid", justifyItems: "start" }}>
          <DisclosureButton {...button.buttonProps} style={{ marginInlineStart: -12 }}>{t("agents.other.link")}</DisclosureButton>
          <DisclosurePanel {...button.panelProps} style={{ justifySelf: "stretch" }}>{entry}</DisclosurePanel>
        </div>
      </figure>
    </div>
  );
}
export const TriggerOptions: Story = { name: "Triggers: quiet link or DisclosureButton (decision)", render: () => <Triggers /> };
