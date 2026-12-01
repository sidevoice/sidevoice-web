import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { HostAgentRow, HostAgentsPanel } from "./HostAgentsPanel";
import { Button, Segmented } from "@sidevoice/ui/primitives";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import type { AgentManualStep, DetectedAgent, HostAgentsState } from "../../state/room-types";

/* A machine's coding agent, one row of its Agents panel (Settings › Machines, the setup's agents step): the agent's mark,
 * its name and version, where it stands as a Badge `tag` beside the name (Providers' tones: neutral while busy or not
 * connected, positive connected, warning needs attention, danger an action that failed), a line under the name only when
 * there is more to say, and its actions at the row's end — Connect and Disconnect as `secondary` buttons with the Link
 * and Unlink icons (Update, a fix to what is there, without one), and doing it by hand as a disclosure. Each specimen is
 * the real row on a room store seeded as the connector reports the agent: its registration and what it can do (the
 * `agent` the panel passes), and what the row reads from the store (`busy`, `actionErrors`). A failed action opens the
 * steps by hand under the row, as the page does. The buttons do nothing here (no `sidevoiceActions`). Two moments are
 * the row's own state, reached as a person reaches them: Connected a moment ago (the listing turning Connected; it lasts
 * 5 s, Replay draws it again) and Disconnect's question (the button pressed): a modal (ConfirmDialog), shown on a page of
 * its own (DisconnectAsked), not in the docs, where it would cover them. */

const FP = "fp-nuc";
const CONNECTOR = "/opt/sidevoice/bin/connector";
/** The connector's steps for each harness, as it writes them: connecting, updating, disconnecting, replacing. */
const STEPS: Record<string, NonNullable<DetectedAgent["manual"]>> = {
  codex: {
    connect: [{ command: `codex mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }],
    update: [{ command: "codex mcp remove sidevoice" }, { command: `codex mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }],
    disconnect: [{ command: "codex mcp remove sidevoice" }],
  },
  claude: {
    connect: [{ command: `claude mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }],
    disconnect: [{ command: "claude mcp remove sidevoice" }],
    replace: [{ command: "claude mcp remove sidevoice" }, { command: `claude mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }],
  },
};
const CURSOR_FILE: AgentManualStep = { file: "~/.cursor/mcp.json", snippet: `"sidevoice": { "command": "${CONNECTOR}", "args": ["mcp", "--stdio"] }` };
const AGENTS: Record<string, Pick<DetectedAgent, "id" | "label" | "version" | "manual" | "instructions">> = {
  codex: { id: "codex", label: "Codex", version: "0.157.0", manual: STEPS.codex },
  claude: { id: "claude", label: "Claude Code", version: "2.0.14", manual: STEPS.claude },
  cursor: { id: "cursor", label: "Cursor", version: "1.7.2", manual: { connect: [CURSOR_FILE] }, instructions: CURSOR_FILE },
};

/** An agent as the connector reports it: installed, Sidevoice not added yet, everything doable by the connector itself. */
const agent = (id: keyof typeof AGENTS, changes: Partial<DetectedAgent> = {}): DetectedAgent => ({
  ...AGENTS[id], present: true, registration: "not-connected", connect: "auto", can: { connect: true, update: true, disconnect: true }, ...changes,
});

type RowFacts = Partial<Pick<HostAgentsState, "busy" | "actionErrors">>;
/** The machine's listing as the store keeps it: searched two minutes ago, what the row reads on top. */
const listing = (agents: DetectedAgent[], facts: RowFacts = {}): HostAgentsState => ({
  status: "ready", error: null, busy: {}, actionErrors: {}, ...facts,
  value: { agents, scanned_at: new Date(Date.now() - 120_000).toISOString(),
    custom: { command: `${CONNECTOR} mcp --stdio`, snippet: JSON.stringify({ mcpServers: { sidevoice: { command: CONNECTOR, args: ["mcp", "--stdio"] } } }) } },
});

function Seeded({ state, children }: { state: HostAgentsState; children: ReactNode }) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch({ hostAgents: { [FP]: state } } as never);
    return store;
  });
  return <RoomStoreContext.Provider value={store}>{children}</RoomStoreContext.Provider>;
}

interface Specimen {
  name: string;
  note: string;
  agent: DetectedAgent;
  facts?: RowFacts;
  /** What a person presses on it once it is drawn (the story's play): its disclosure. */
  press?: "howto";
}

function Labelled({ name, note, press, children }: { name: string; note: string; press?: Specimen["press"]; children: ReactNode }) {
  return (
    <div data-press={press}>
      <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
      <span className="muted" style={{ display: "block", marginBottom: 6, fontSize: "var(--sv-font-xs)" }}>{note}</span>
      {children}
    </div>
  );
}

function Row({ specimen: { agent, facts } }: { specimen: Specimen }) {
  return <Seeded state={listing([agent], facts)}><ul className="host-agent-rows"><HostAgentRow fp={FP} agent={agent} /></ul></Seeded>;
}

function Rows({ specimens, children }: { specimens: Specimen[]; children?: ReactNode }) {
  return (
    <div className="catalogue-stack" style={{ maxWidth: 600 }}>
      {specimens.map((specimen) => <Labelled key={specimen.name} {...specimen}><Row specimen={specimen} /></Labelled>)}
      {children}
    </div>
  );
}

/** Connected a moment ago: the row drawn Not connected, then its listing says Connected, as after Connect. */
function JustConnected() {
  const [registration, setRegistration] = useState<DetectedAgent["registration"]>("not-connected");
  useEffect(() => setRegistration("connected"), []);
  const codex = agent("codex", { registration });
  return <Seeded state={listing([codex])}><ul className="host-agent-rows"><HostAgentRow fp={FP} agent={codex} /></ul></Seeded>;
}

function Replayed({ children }: { children: (round: number) => ReactNode }) {
  const [round, setRound] = useState(0);
  return <div style={{ display: "grid", gap: 6 }}>
    {children(round)}
    <Button variant="ghost" tone="neutral" size="sm" style={{ justifySelf: "start" }} onClick={() => setRound((value) => value + 1)}>Replay</Button>
  </div>;
}

/** Presses what each specimen asks to be pressed, in every theme's copy; then a press elsewhere, as the person moves on,
 *  so the hint a click keeps open (Tooltip) goes. */
async function press({ canvasElement }: { canvasElement: HTMLElement }) {
  const pressed = [...canvasElement.querySelectorAll<HTMLButtonElement>("[data-press=howto] .host-agent-actions .ui-disclosure")];
  if (!pressed.length) return;
  pressed.forEach((button) => button.click());
  // Its panel grown (DisclosurePanel), then the press elsewhere.
  await new Promise((resolve) => setTimeout(resolve, 400));
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
}

const meta = {
  title: "Product/Settings/HostAgentRow",
  component: HostAgentRow,
  args: { fp: FP, agent: agent("codex") },
  argTypes: { fp: { control: false }, agent: { control: false } },
  play: async (context) => press(context),
} satisfies Meta<typeof HostAgentRow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The rows in their panel, as Settings › Machines shows a machine's agents: the heading with when it was searched and
 *  searching again, one agent not connected, one connected, one set up by an older Sidevoice; under them, the way to
 *  connect an agent the list does not show. */
export const InItsPanel: Story = {
  render: () => (
    <div style={{ maxWidth: 600 }}>
      <Seeded state={listing([agent("codex"), agent("claude", { registration: "connected" }), agent("cursor", { registration: "outdated" })])}>
        <HostAgentsPanel fp={FP} />
      </Seeded>
    </div>
  ),
};

/** Where it stands with nothing going on: Not connected (and its steps by hand opened), Connected (and a moment after
 *  Connect), a connector that can only say how to do it by hand, and a registration this app does not know. */
export const AtRest: Story = {
  render: () => (
    <Rows specimens={[
      { name: "Not connected", note: "Badge outline neutral + dot · I’ll do it myself · Connect (secondary, Link)", agent: agent("codex") },
      { name: "Not connected · steps by hand open", note: "the disclosure pressed: the connector’s steps, each to copy", agent: agent("codex"), press: "howto" },
      { name: "Connected", note: "Badge outline positive, no dot · I’ll do it myself (remove) · Disconnect (secondary, Unlink)", agent: agent("claude", { registration: "connected" }) },
      { name: "Manual only", note: "the connector can’t add it: no Connect, “Connect it manually” under the name", agent: agent("codex", { can: { connect: false, update: false, disconnect: true } }) },
      { name: "Unknown (the connector’s)", note: "registration “unknown”: neutral + dot, no Connect; its disclosure opens nothing", agent: agent("codex", { registration: "unknown" }) },
      { name: "Unrecognised registration", note: "one this app doesn’t know (core#112): read as unknown, no steps by hand; Connect as the connector can",
        agent: agent("codex", { registration: "needs-restart" as DetectedAgent["registration"] }) },
    ]}>
      <Labelled name="Connected · a moment after Connect" note="the row’s own 5 s: positive tag, “ready for new conversations” in the positive ink">
        <Replayed>{(round) => <JustConnected key={round} />}</Replayed>
      </Labelled>
    </Rows>
  ),
};

/** What it is doing meanwhile, in a neutral tag without a dot, the button it pressed loading. Disconnect asks first, in its
 *  question: DisconnectAsked. */
export const Busy: Story = {
  render: () => (
    <Rows specimens={[
      { name: "Connecting…", note: "busy connect: Connect loading, the disclosure disabled", agent: agent("codex"), facts: { busy: { codex: "connect" } } },
      { name: "Disconnecting…", note: "busy disconnect: Disconnect loading", agent: agent("claude", { registration: "connected" }), facts: { busy: { claude: "disconnect" } } },
    ]} />
  ),
};

/** Disconnect pressed: its question, a modal over the page (ConfirmDialog) — what it does, Cancel focused, then Remove
 *  from the agent in danger with the link broken. Escape, the scrim or Cancel call it off. Pressed in the light copy only
 *  (one modal at a time); not in the docs. */
export const DisconnectAsked: Story = {
  tags: ["!autodocs"],
  render: () => <Rows specimens={[
    { name: "Connected · Disconnect pressed", note: "ConfirmDialog: Disconnect Claude Code? · Cancel (ghost, focused) · Remove from Claude Code (danger, Unlink)", agent: agent("claude", { registration: "connected" }) },
  ]} />,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>(".host-agent-actions .ui-button--danger-text")?.click();
  },
};

/** An action that failed: danger tag with its dot, why under the name (an alert, its Details where there are any), and the
 *  steps by hand opened under the row. A change applied but not checked afterwards did not fail: unknown until searched. */
export const Failed: Story = {
  render: () => (
    <Rows specimens={[
      { name: "Couldn’t connect", note: "actionErrors connect", agent: agent("codex"), facts: { actionErrors: { codex: { key: "connect-failed", action: "connect" } } } },
      { name: "Couldn’t update", note: "an older Sidevoice’s entry, Update failed", agent: agent("codex", { registration: "outdated" }), facts: { actionErrors: { codex: { key: "connect-failed", action: "connect" } } } },
      { name: "Couldn’t disconnect", note: "actionErrors disconnect (Sidevoice not running there)", agent: agent("claude", { registration: "connected" }), facts: { actionErrors: { claude: { key: "no-connector", action: "disconnect" } } } },
      { name: "Applied, not checked", note: "scan-failed-after: neutral + dot, unknown; the line says why", agent: agent("codex"),
        facts: { actionErrors: { codex: { key: "agents.scan-failed-after", params: { agent: "Codex" }, action: "connect" } } } },
    ]} />
  ),
};

/** Needs attention, in a warning tag with its dot: why in a short line, what it means and what to do in its (i). Another
 *  ‘sidevoice’ entry and unreadable settings are left alone (no Connect); an older Sidevoice’s entry reads Update. And the
 *  connector’s delivery readiness, a chip of its own in the line, opening its reasons. */
export const NeedsAttention: Story = {
  render: () => (
    <Rows specimens={[
      { name: "Foreign", note: "another ‘sidevoice’ entry: read-only, Replace manually", agent: agent("claude", { registration: "foreign" }) },
      { name: "Outdated", note: "an older Sidevoice’s entry: Update (secondary, no icon)", agent: agent("codex", { registration: "outdated" }) },
      { name: "Invalid", note: "its MCP settings can’t be read: read-only, the file in its (i)", agent: agent("cursor", { registration: "invalid" }) },
      { name: "Connected · readiness needs attention", note: "readiness needs_attention: a warning Badge in a disclosure",
        agent: agent("claude", { registration: "connected", readiness: { state: "needs_attention", reasons: [{ code: "other.future", message: "Restart Claude Code to load the new MCP server." }] } }) },
    ]} />
  ),
};

/** What a touch phone's tokens make of the type and the controls (ui/styles/tokens.css, pointer coarse under 768px: xs 13,
 *  sm 15, md and the body 17 (the body's is what an agent's name inherits), lines ×1.12, controls 36 / 44), set on a
 *  specimen so the catalogue's page draws it at a phone's sizes. */
const PHONE_TYPE = { "--sv-font-xs": "13px", "--sv-font-sm": "15px", "--sv-font-md": "17px", "--sv-font-body": "17px", "--sv-line-k": "1.12",
  "--sv-control-sm": "36px", "--sv-control-md": "44px", fontSize: "var(--sv-font-body)" } as CSSProperties;
const SCREENS = [320, 360, 390] as const;

/** A screen `width` px wide, as Settings lays a machine's page out on it: the list 16px in from either side (settings.css). */
function Screen({ width, phoneType, children }: { width: number; phoneType: boolean; children: ReactNode }) {
  return <div style={{ display: "grid", alignContent: "start", gap: 16, width, boxSizing: "border-box", padding: "0 16px", ...(phoneType ? PHONE_TYPE : {}) }}>
    <p className="catalogue-label" style={{ margin: 0 }}>{width}px</p>
    {children}
  </div>;
}

const PHONE_ROWS: Specimen[] = [
  { name: "Couldn’t connect", note: "the failure under the row, the steps by hand opened", agent: agent("codex"), facts: { actionErrors: { codex: { key: "connect-failed", action: "connect" } } } },
  { name: "Unknown", note: "the longest state: a line of its own under the name", agent: agent("claude", { registration: "unknown" }) },
  { name: "Needs attention · readiness", note: "its line's words, their (i), then the readiness chip, under them when it does not fit",
    agent: agent("codex", { registration: "outdated", readiness: { state: "needs_attention", reasons: [{ code: "other.future", message: "Restart Codex to load the new MCP server." }] } }) },
  { name: "Connected · readiness", note: "its line holds the readiness chip", agent: agent("claude", { registration: "connected", readiness: { state: "needs_attention", reasons: [{ code: "other.future", message: "Restart Claude Code to load the new MCP server." }] } }) },
  { name: "Manual only", note: "one action: the steps by hand", agent: agent("cursor", { can: { connect: false, update: false, disconnect: true } }) },
  { name: "Busy", note: "Connecting…: Connect loading", agent: agent("codex"), facts: { busy: { codex: "connect" } } },
];

/** The narrow rows, at 320, 360 and 390px, with the toolbar's choices: the type (a touch phone's, or a desktop's in a narrow
 *  window) and the actions' order (Decision for the human). */
function Phones() {
  const [phoneType, setPhoneType] = useState(true);
  const [order, setOrder] = useState<"desktop" | "main-first">("desktop");
  return <div style={{ display: "grid", gap: 16 }}>
    <div className="catalogue-row" style={{ flexWrap: "wrap" }}>
      <Segmented size="sm" label="Type" value={phoneType ? "phone" : "desktop"} onChange={(value) => setPhoneType(value === "phone")}
        items={[{ value: "phone", label: "A touch phone’s" }, { value: "desktop", label: "A narrow desktop window’s" }]} />
      <Segmented size="sm" label="Actions" value={order} onChange={setOrder}
        items={[{ value: "desktop", label: "In the desktop’s order" }, { value: "main-first", label: "The main action first" }]} />
    </div>
    <div data-host-agent-actions={order === "desktop" ? undefined : order} style={{ display: "flex", alignItems: "flex-start", gap: 24 }}>
      {SCREENS.map((width) => <Screen key={width} width={width} phoneType={phoneType}>
        <Seeded state={listing([agent("codex"), agent("claude", { registration: "connected" }), agent("cursor", { registration: "outdated" })])}>
          <HostAgentsPanel fp={FP} />
        </Seeded>
        {PHONE_ROWS.map((specimen) => <Labelled key={specimen.name} {...specimen}><Row specimen={specimen} /></Labelled>)}
        <Labelled name="Steps by hand open" note="the disclosure pressed: its panel under the row, the row’s inset" press="howto"><Row specimen={{ name: "", note: "", agent: agent("codex") }} /></Labelled>
        <Labelled name="Connected · a moment after Connect" note="the line under the name for 5 s">
          <Replayed>{(round) => <JustConnected key={round} />}</Replayed>
        </Labelled>
      </Screen>)}
    </div>
  </div>;
}

/** On a phone: the list narrower than 560px (the row's own width decides, not the window's) lays each row out in three lines,
 *  all starting at the words' edge, the agent's mark centred on the first: its name with where it stands (the Badge drops
 *  under the name whole when they do not fit side by side; cut short only where even a line of its own is too narrow, its
 *  whole label in its tooltip), the line of what there is more to say (wrapping, never cut), then the actions in a row of
 *  their own, in the desktop's order (the order they are tabbed in), the next one under the first when they do not fit (in
 *  a phone's type, two usually do not); the main one first is the comparison. What opens under the row keeps the row's
 *  inset. At 320,
 *  360 and 390px, in a touch phone's type and controls (or a desktop's, as in the desktop app's narrow window). */
export const OnAPhone: Story = {
  parameters: { catalogue: { width: 1120 } },
  render: () => <Phones />,
};
