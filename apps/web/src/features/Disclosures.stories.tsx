import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState, type ReactNode } from "react";
import type { ModelBuild } from "@sidevoice/engine";
import { Alert, DisclosureButton, DisclosureLink, DisclosurePanel, Snippet, useDisclosure } from "@sidevoice/ui/primitives";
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
 * chevron turning with it. Its trigger follows one rule (decided 2026-12-03; Triggers, last): a DisclosureButton for secondary
 * options that change something, the quiet link (DisclosureLink) for help and explanations that change nothing. Each is the real component on a room store seeded as the page has it (as its own story seeds
 * it), its disclosures pressed by the story's play, as a person presses them:
 *   Settings › a machine's agents: "I'll do it myself" on a row (its steps by hand), the readiness chip (why it needs
 *     attention) and "Don't see yours? Connect it by hand" (the entry to paste);
 *   the pairing form (Settings › Machines › Add, the setup's step): "Enter the machine's address" and "How do I get a code?";
 *   preparing this computer (the setup, Settings › This device): "I'll do it myself";
 *   Settings › Crash reports: "See what is sent" (and "See logs": Product › Crash reports › CrashReportsSettings › Logs open);
 *   Settings › Voice, under a model: "Advanced: how it runs";
 *   a failure's "Details" (its raw text), in an Alert (a field's error with Details is one), wherever a failure is said.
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
      agent({ id: "grok", label: "Grok Build", version: "2.0.25", registration: "connected",
        manual: { disconnect: [{ file: "~/.grok/config.toml", snippet: `[mcp_servers.sidevoice]` }] } }),
      agent({ id: "opencode", label: "OpenCode", version: "2.6.1" }),
      agent({ id: "copilot", label: "GitHub Copilot", version: "1.0.4" }),
      agent({ id: "pi", label: "Pi", version: "1.10.0" }),
      agent({ id: "openclaw", label: "OpenClaw", version: "2026.12.15" }),
      agent({ id: "hermes", label: "Hermes Agent", version: "1.0.7" }),
    ],
  },
} as HostAgentsState;

/** A machine's agents: Codex's steps by hand, the other harnesses, and the way to connect an agent the list doesn't show. */
export const MachineAgents: Story = {
  name: "Settings › a machine's agents",
  render: () => <div style={{ maxWidth: 640 }}><Seeded facts={{ hostAgents: { [FP]: AGENTS } }}><HostAgentsPanel fp={FP} /></Seeded></div>,
  play: press(".host-agent-row[data-registration=not-connected] .ui-disclosure, .host-agent-readiness-toggle, .host-agent-other-link"),
};

/** The pairing form: the machine's address (its DisclosureButton: a field) and how to get a code (its quiet link: help), both open. */
/** Ids of its own for each copy the catalogue draws (light and dark), so no trigger names the other copy's panel. */
function PairingSpecimen() {
  const id = useId();
  return <div style={{ maxWidth: 520 }}><Seeded facts={{}}><PairMachine idPrefix={"pairing" + id} /></Seeded></div>;
}
export const Pairing: Story = {
  name: "Pairing a machine",
  render: () => <PairingSpecimen />,
  play: press(".pairing-address-toggle, .pairing-how-toggle"),
};

/** Preparing this computer, where the app installs Sidevoice itself: Prepare, then "I'll do it myself" open — the command
 *  and the wait. The app here also offers the install (`localHost.install`), over the catalogue's desktop app. */
// One snapshot, the same object at every read: useSyncExternalStore takes a new one for a change, and a fresh object at each
// read re-renders for ever (React's "Maximum update depth exceeded", #185).
const IDLE = { phase: "idle" } as const;
const idle: LocalHostInstallController = { getSnapshot: () => IDLE, subscribe: () => () => undefined, start: () => false, cancel: async () => false, clear: () => undefined };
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

/* ----- Triggers: the rule (decided 2026-12-03). What a disclosure opens says which trigger opens it:
 *   DisclosureButton (a ghost sm button, its chevron at the end) — secondary options that change something here: a field, a
 *     choice, advanced settings; or this place's own action done another way, which the place watches for and shows when it is
 *     done (a row's "I'll do it myself");
 *   DisclosureLink (the quiet link: muted words underlined in a hairline, the chevron after them) — help and explanations that
 *     change nothing here and that nothing here waits on: how to do something elsewhere ("Don't see yours? Connect it by hand"
 *     is for an agent the page does not list: nothing on it watches), why something is so, what is sent, a failure's Details.
 * Both turn their chevron with the panel, which is the same DisclosurePanel. One exception: a state chip that opens its reasons
 * (an agent's readiness) is a DisclosureButton with the chip for its face. Every place the app has one, with its trigger and why. */
type Kind = "button" | "link";
const PLACES: { where: string; trigger: string; kind: Kind; why: string }[] = [
  { where: "Settings › Voice, under a model", trigger: "Advanced: how it runs", kind: "button", why: "Choices that change how the model runs." },
  { where: "Pairing a machine", trigger: "Enter the machine's address", kind: "button", why: "A field: it changes where the pairing goes." },
  { where: "Settings › a machine's agents, a row", trigger: "I'll do it myself", kind: "button", why: "The row's action done by hand: the steps change the agent, and the row watches for it." },
  { where: "Preparing this computer", trigger: "I'll do it myself", kind: "button", why: "The step done by hand: the command installs Sidevoice." },
  { where: "Settings › a machine's agents, a row", trigger: "Needs attention (a chip)", kind: "button", why: "The exception: a state chip that opens its reasons keeps its chip (it is the state, seen first)." },
  { where: "Settings › a machine's agents, the foot", trigger: "Don't see yours? Connect it by hand", kind: "link", why: "Help: how to connect an agent the list does not show; nothing here watches for it." },
  { where: "Pairing a machine", trigger: "How do I get a code?", kind: "link", why: "Help: the command to run on the other machine." },
  { where: "Settings › Crash reports", trigger: "See what is sent", kind: "link", why: "An explanation: the report's preview." },
  { where: "Settings › Crash reports", trigger: "See logs", kind: "link", why: "To read: the logs, filtered and copied, never changed." },
  { where: "Every failure's Alert (a field's error with Details too)", trigger: "Details", kind: "link", why: "An explanation: the raw text of what failed." },
];

function Triggers() {
  const t = translator();
  const link = useDisclosure();
  const button = useDisclosure();
  return (
    <div style={{ display: "grid", gap: 24, maxWidth: 880 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))", gap: 32 }}>
        <figure style={{ margin: 0, display: "grid", gap: 12, alignContent: "start" }}>
          <figcaption><strong>DisclosureButton</strong> — secondary options that change something</figcaption>
          <div style={{ display: "grid", justifyItems: "start" }}>
            <DisclosureButton {...button.buttonProps} style={{ marginInlineStart: -12 }}>{t("runtime.advanced")}</DisclosureButton>
            <DisclosurePanel {...button.panelProps} style={{ justifySelf: "stretch" }}><p className="muted">{"Automatic, or one of this device's builds."}</p></DisclosurePanel>
          </div>
        </figure>
        <figure style={{ margin: 0, display: "grid", gap: 12, alignContent: "start" }}>
          <figcaption><strong>DisclosureLink</strong> — help and explanations that change nothing</figcaption>
          <div style={{ display: "grid", justifyItems: "start" }}>
            <DisclosureLink {...link.buttonProps}>{t("agents.other.link")}</DisclosureLink>
            <DisclosurePanel {...link.panelProps} style={{ justifySelf: "stretch" }}>
              <p className="muted">{t("agents.other.detail")}</p><Snippet text={`"sidevoice": {\n  "command": "${CONNECTOR}"\n}`} label={t("agents.other.copy")} />
            </DisclosurePanel>
          </div>
        </figure>
      </div>
      <table className="catalogue-table">
        <thead><tr><th>Where</th><th>Trigger</th><th>Opens from</th><th>Why</th></tr></thead>
        <tbody>{PLACES.map((place) => <tr key={place.where + place.trigger}>
          <td>{place.where}</td><td>{place.trigger}</td><td>{place.kind === "button" ? "DisclosureButton" : "DisclosureLink"}</td><td>{place.why}</td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}
export const TriggerRule: Story = { name: "Triggers: the rule", render: () => <Triggers /> };
