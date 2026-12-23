import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "./Badge";
import { AgentLogo, CheckIcon, ConversationsIcon, ModelsIcon, TranscriptionIcon } from "../icons/Icons";
import { STATUS_TONE, type Status } from "./status";

const TONES: BadgeTone[] = ["neutral", "accent", "voice"];
const STATUSES = Object.keys(STATUS_TONE) as Status[];
const STATUS_WORDS: Record<Status, string> = { connected: "Connected", disconnected: "Not connected", attention: "Needs attention", error: "Couldn’t connect", pending: "Checking…" };

const meta = {
  title: "Primitives/Badge",
  component: Badge,
  args: { tone: "neutral", appearance: "soft", size: "md", children: "Downloaded" },
  argTypes: {
    tone: { control: "inline-radio", options: TONES },
    status: { control: "inline-radio", options: [undefined, ...STATUSES] },
    appearance: { control: "inline-radio", options: ["soft", "outline", "solid", "glass", "plain"] },
    size: { control: "inline-radio", options: ["xs", "sm", "md", "stage"] },
    count: { control: "number" },
    max: { control: "number" },
    ring: { control: "boolean" },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A live state names its meaning (`status`), never a colour (ui/primitives/status.ts, the operator's rule): grey not
 *  connected, green connected or ready (with its green dot), amber needs the person, red errors only; pending (on its way)
 *  is grey without a dot. The dot is the StatusDot of the same meaning. Soft and outline (a row's state beside its name). */
export const Statuses: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row">{STATUSES.map((status) => <Badge key={status} status={status}>{STATUS_WORDS[status]}</Badge>)}</div>
      <div className="catalogue-row">{STATUSES.map((status) => <Badge key={status} status={status} appearance="outline" size="sm">{STATUS_WORDS[status]}</Badge>)}</div>
    </div>
  ),
};

/** A fact names its tone: neutral, accent ("Recommended", "New", a model's hardware) or voice (mostaza). Soft is a tinted
 *  fill and its ink, shifted together per tone (≥ 4.5:1 in both themes). */
export const Tones: Story = {
  render: () => <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>,
};

/** Outline: a row's status beside its name (a provider, an agent). Solid: a count on an icon. Glass: the call stage. */
export const Appearances: Story = {
  render: () => (
    <div className="catalogue-stack">
      <p className="catalogue-label">soft</p>
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}<Badge status="connected">Connected</Badge></div>
      <p className="catalogue-label">outline</p>
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone} appearance="outline" size="sm">{tone}</Badge>)}
        {STATUSES.map((status) => <Badge key={status} status={status} appearance="outline" size="sm">{STATUS_WORDS[status]}</Badge>)}</div>
      <p className="catalogue-label">solid (counts)</p>
      <div className="catalogue-row"><Badge tone="accent" appearance="solid" count={3} /><Badge tone="accent" appearance="solid" count={12} /><Badge tone="voice" appearance="solid" count={7} /><Badge appearance="solid" count={42} /></div>
      <p className="catalogue-label">plain (stage)</p>
      <div className="catalogue-row">
        <Badge size="stage" appearance="plain" icon={<ConversationsIcon size={12} />}>gpt-5.5 · high</Badge>
      </div>
      <p className="catalogue-label">glass (the desktop card's picture of the stage)</p>
      <div className="catalogue-row" style={{ padding: 16, borderRadius: 18, background: "var(--sv-stage-bg)", ["--chip-fs" as string]: "13px" }}>
        <Badge size="stage" appearance="glass" icon={<ConversationsIcon size={12} />}>gpt-5.5 · high</Badge>
      </div>
    </div>
  ),
};

/** 16 / 20 / 24 px. xs only in dense lists (the logs' pieces). */
export const Sizes: Story = {
  render: () => (
    <div className="catalogue-stack">
      {(["xs", "sm", "md"] as const).map((size) => (
        <div key={size} className="catalogue-row">
          <span className="catalogue-label" style={{ width: 32, margin: 0 }}>{size}</span>
          <Badge size={size}>Connector</Badge><Badge size={size} tone="accent" icon={<TranscriptionIcon />}>Transcription</Badge>
          <Badge size={size} status="connected">Connected</Badge><Badge size={size} tone="accent" appearance="solid" count={4} />
          <Badge size={size} appearance="outline" minWidth={size === "xs" ? "5.7em" : undefined}>Engine</Badge>
        </div>
      ))}
    </div>
  ),
};

/** Icon (in the dot's place: Allowed's check), dot, count. */
export const Content: Story = {
  render: () => (
    <div className="catalogue-row">
      <Badge status="connected" icon={<CheckIcon />}>Allowed</Badge>
      <Badge size="sm" icon={<ConversationsIcon />}>3</Badge>
      <Badge status="connected" size="sm">Connected</Badge>
      <Badge tone="accent" appearance="solid" size="xs" count={3} />
    </div>
  ),
};

/** A count on an icon's corner, as a notification count (the gear's, the conversations rail's): solid, `ring` (2px of the
 *  ground behind it, --dot-ring, so it reads as cut out of the icon), and `max` (past it, "99+"; the whole count is the
 *  control's name). Its place is its caller's: here as the rail places it, on the icon's corner (3px past its middle, 10px over its top). */
export const OnAnIcon: Story = {
  name: "On an icon (ring, max)",
  render: () => (
    <div className="catalogue-row" style={{ gap: 28, padding: "12px 16px", background: "var(--sv-bg-subtle)", ["--dot-ring" as string]: "var(--sv-bg-subtle)" }}>
      {[1, 3, 12, 100].map((count) => (
        <span key={count} style={{ position: "relative", display: "inline-grid", gridTemplateColumns: "16px", width: 16, height: 16, color: "var(--sv-text-muted)" }}>
          <ConversationsIcon size={16} />
          <Badge appearance="solid" size="xs" count={count} max={99} ring aria-hidden="true" style={{ position: "absolute", top: -10, insetInlineStart: 11 }} />
        </span>
      ))}
      <span style={{ position: "relative", display: "inline-grid", gridTemplateColumns: "16px", width: 16, height: 16, color: "var(--sv-text-muted)" }}>
        <ConversationsIcon size={16} />
        <Badge tone="accent" appearance="solid" size="xs" count={2} ring aria-hidden="true" style={{ position: "absolute", top: -10, insetInlineStart: 11 }} />
      </span>
    </div>
  ),
};

/** The phone's text size (lib/text-scale.ts: 0.8–2, iOS Dynamic Type and Android's font scale, said as --sv-text-scale):
 *  each badge's pill grows with its type, never shrinks under its size's height (16 / 20 / 24px), so a count's "99+"
 *  stays inside it. A count on an icon (`ring`) follows the text only to 1.25× (the icon keeps its size), or less where
 *  its place has less room (the conversations rail's: 1.05×, `--badge-scale-max`: the third icon). Each column is drawn at
 *  its scale, as the root would say it. */
export const AtTheTextSizes: Story = {
  name: "At the phone's text sizes",
  render: () => (
    <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32 }}>
      {[0.8, 1, 1.35, 2].map((scale) => (
        <div key={scale} className="catalogue-stack" style={{ gap: 12, ["--sv-text-scale" as string]: String(scale), ["--sv-font-xs" as string]: `calc(var(--sv-font-xs-base) * ${scale})` }}>
          <p className="catalogue-label" style={{ margin: 0 }}>{scale}×</p>
          <div className="catalogue-row"><Badge appearance="solid" size="xs" count={3} /><Badge appearance="solid" size="xs" count={12} /><Badge appearance="solid" size="xs" count={100} max={99} /></div>
          <div className="catalogue-row" style={{ gap: 28, padding: "12px 16px", background: "var(--sv-bg-subtle)", ["--dot-ring" as string]: "var(--sv-bg-subtle)" }}>
            {[{ count: 3 }, { count: 100 }, { count: 100, most: "1.05" }].map(({ count, most }) => (
              <span key={`${count}-${most ?? ""}`}
                style={{ position: "relative", display: "inline-grid", gridTemplateColumns: "16px", width: 16, height: 16, color: "var(--sv-text-muted)", ...(most ? { ["--badge-scale-max" as string]: most } : {}) }}>
                <ConversationsIcon size={16} />
                <Badge appearance="solid" size="xs" count={count} max={99} ring aria-hidden="true" style={{ position: "absolute", top: -10, insetInlineStart: 11 }} />
              </span>
            ))}
          </div>
          <div className="catalogue-row"><Badge size="xs" appearance="outline" minWidth="5.7em">Engine</Badge><Badge size="sm" status="connected" appearance="outline">Connected</Badge><Badge status="attention">Needs attention</Badge></div>
        </div>
      ))}
    </div>
  ),
};

/** A frame `width` px wide, its width said above it. */
function Frame({ width, label, children }: { width: number; label: string; children: ReactNode }) {
  return <div style={{ display: "grid", gap: 6 }}>
    <p className="catalogue-label" style={{ margin: 0 }}>{label} · {width}px</p>
    <div style={{ width, padding: 12, boxSizing: "border-box", border: "1px dashed var(--sv-border-strong)", borderRadius: 12, background: "var(--sv-surface)" }}>{children}</div>
  </div>;
}

/** A name and its state, as a provider's or an agent's row draws them: the line wraps as a group (flex-wrap), the badge
 *  never. */
function NameAndState({ name, children }: { name: string; children: ReactNode }) {
  return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", minWidth: 0 }}>
    <strong style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</strong>{children}
  </div>;
}

const GPU = "GPU · Apple M3 Max (40-core) · Metal";

/** Long content (T4, operator 2026-11-30): a badge never breaks in two. One line; where its row has no room it is cut short
 *  with an ellipsis, the whole label in a Tooltip (only then: point at it, or Tab to it) and in its accessible name (the
 *  text is all there). Beside a name, the row wraps as a group first, so the badge goes under the name whole and is cut
 *  short only when even a line of its own is too narrow. Phone width (360) and narrower. */
export const LongContent: Story = {
  parameters: { catalogue: { width: 360 } },
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 360 }}>
      <Frame width={360} label="phone, a spec sheet's hardware">
        <Badge tone="accent">{GPU}</Badge>
      </Frame>
      <Frame width={200} label="narrow">
        <Badge tone="accent">{GPU}</Badge>
      </Frame>
      <Frame width={320} label="phone, an agent's row">
        <NameAndState name="Claude Code 2.0.14"><Badge appearance="outline" size="sm" status="disconnected">Connection status is unknown</Badge></NameAndState>
      </Frame>
      <Frame width={200} label="narrow, the same row">
        <NameAndState name="Claude Code 2.0.14"><Badge appearance="outline" size="sm" status="disconnected">Verbindungsstatus ist unbekannt</Badge></NameAndState>
      </Frame>
      <Frame width={240} label="a group of badges (a build's)">
        <NameAndState name="MLX · int4"><Badge tone="accent">Recommended</Badge><Badge status="connected">On this device</Badge></NameAndState>
      </Frame>
    </div>
  ),
};

/* ---- Decision for the human (operator's proposal, NOT approved; nothing in the app uses it) ---------------------- */

/** A proposed Tag: neutral grey, an optional icon, no dot and no colour. Drawn here with the Badge's neutral soft look; it
 *  would be a component of its own if approved. */
function ProposedTag({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <Badge tone="neutral" icon={icon}>{children}</Badge>;
}

/** Decision for the human — facts as a neutral Tag (the operator's open proposal, not implemented): colour and a dot only
 *  for live states (the status Badge); facts — the model in use, the hardware, "On this device", "Recommended" — a neutral
 *  grey Tag with an optional icon; on the call screen the model line as small text and an icon, not a pill. Today on the
 *  left, the proposal on the right. */
export const DecisionTagForFacts: Story = {
  name: "Decision for the human: Tag for facts",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "12px 28px", alignItems: "center" }}>
      <span className="catalogue-label" style={{ margin: 0 }}>fact</span><span className="catalogue-label" style={{ margin: 0 }}>today</span><span className="catalogue-label" style={{ margin: 0 }}>proposal: Tag</span>
      <span>Hardware (spec sheet)</span><Badge tone="accent">GPU · Metal</Badge><ProposedTag>GPU · Metal</ProposedTag>
      <span>A build on this device</span><Badge status="connected">On this device</Badge><ProposedTag>On this device</ProposedTag>
      <span>The model in use</span><Badge status="connected" size="sm">In use</Badge><ProposedTag icon={<ModelsIcon />}>In use</ProposedTag>
      <span>Recommended</span><Badge tone="accent">Recommended</Badge><ProposedTag>Recommended</ProposedTag>
      <span>Call screen: harness · model</span>
      <span style={{ padding: 10, borderRadius: 14, background: "var(--sv-stage-bg)", ["--chip-fs" as string]: "13px" }}><Badge size="stage" appearance="glass" icon={<AgentLogo size={12} />}>opus-4.5 · high</Badge></span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "var(--sv-font-xs)", color: "var(--sv-text-muted)" }}><AgentLogo size={12} />opus-4.5 · high</span>
      <span>A live state (unchanged)</span><Badge status="connected">Connected</Badge><Badge status="connected">Connected</Badge>
    </div>
  ),
};

/** Every small rounded label of the app, as the product draws it. Was nine look-alikes built beside Badge, each with its own height,
 *  padding, type and colours (T20, and T4 before it): a model's purpose (`.model-purpose`), the conversations' count
 *  (`.conversations-chip`), the transcript's "Interrupted" and "Not played" (`.cut-tag`, `.unheard-badge`: two copies of one tag in
 *  one file), its day divider (`.message-day`, a pill of its own), the gear's count (`.settings-notice`), the logs' piece names
 *  (`.logs-piece`), the stage's harness (`.stage-badge`) and the providers' and agents' states (a copy in settings.css). Now each is
 *  a Badge with the props shown; where it sits is its caller's. */
export const InTheProduct: Story = {
  name: "In the product",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(180px, max-content) 1fr", gap: "14px 24px", alignItems: "center" }}>
      <p className="catalogue-label" style={{ margin: 0 }}>Model purpose · sm, icon</p>
      <div className="catalogue-row"><Badge size="sm" icon={<TranscriptionIcon size={13} />}>Transcription</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Model hardware · accent</p>
      <div className="catalogue-row"><Badge tone="accent">GPU · Apple M3 Max</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Conversations count · sm, icon</p>
      <div className="catalogue-row"><Badge size="sm" icon={<ConversationsIcon size={12} />}>3</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Transcript tags · sm</p>
      <div className="catalogue-row"><Badge size="sm">Interrupted</Badge><Badge size="sm">Not played</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Day divider · outline sm</p>
      <div className="catalogue-row"><Badge appearance="outline" size="sm">Yesterday</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Gear count · accent solid xs, ring</p>
      <div className="catalogue-row"><Badge tone="accent" appearance="solid" size="xs" count={2} ring /></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Conversations rail count · solid xs, ring, max 99</p>
      <div className="catalogue-row"><Badge appearance="solid" size="xs" count={3} max={99} ring /><Badge appearance="solid" size="xs" count={12} max={99} ring /><Badge appearance="solid" size="xs" count={100} max={99} ring /></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Log piece · outline xs, min width</p>
      <div className="catalogue-row"><Badge appearance="outline" size="xs" minWidth="5.7em" tooltip={false}>Connector</Badge><Badge appearance="outline" size="xs" minWidth="5.7em" tooltip={false}>Core</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>A row's state · status outline sm</p>
      <div className="catalogue-row"><Badge status="connected" appearance="outline" size="sm">Connected</Badge><Badge status="attention" appearance="outline" size="sm">Needs attention</Badge></div>
      <p className="catalogue-label" style={{ margin: 0 }}>Allowed · status with an icon</p>
      <div className="catalogue-row"><Badge status="connected" icon={<CheckIcon size={12} />}>Allowed</Badge></div>
    </div>
  ),
};
