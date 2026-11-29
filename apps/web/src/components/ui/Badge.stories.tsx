import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge, type BadgeTone } from "./Badge";
import { CheckIcon, ConversationsIcon, TranscriptionIcon } from "./Icons";

const TONES: BadgeTone[] = ["neutral", "accent", "positive", "warning", "danger", "voice"];

const meta = {
  title: "Primitives/Badge",
  component: Badge,
  args: { tone: "neutral", appearance: "soft", size: "md", children: "Downloaded" },
  argTypes: {
    tone: { control: "inline-radio", options: TONES },
    appearance: { control: "inline-radio", options: ["soft", "outline", "solid", "glass"] },
    size: { control: "inline-radio", options: ["xs", "sm", "md", "stage"] },
    dot: { control: "boolean" }, wrap: { control: "boolean" }, count: { control: "number" },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Soft is the default: a tinted fill and its ink, shifted together per tone (≥ 4.5:1 in both themes). Voice is mostaza. */
export const Tones: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone} dot>{tone}</Badge>)}</div>
    </div>
  ),
};

/** Outline: a row's status beside its name (a provider, an agent). Solid: a count on an icon. Glass: the call stage. */
export const Appearances: Story = {
  render: () => (
    <div className="catalogue-stack">
      <p className="catalogue-label">soft</p>
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>
      <p className="catalogue-label">outline</p>
      <div className="catalogue-row">{TONES.map((tone) => <Badge key={tone} tone={tone} appearance="outline" size="sm">{tone}</Badge>)}<Badge appearance="outline" size="sm" dot>Not connected</Badge></div>
      <p className="catalogue-label">solid (counts)</p>
      <div className="catalogue-row"><Badge tone="accent" appearance="solid" count={3} /><Badge tone="accent" appearance="solid" count={12} /><Badge tone="danger" appearance="solid" count={1} /><Badge tone="voice" appearance="solid" count={7} /><Badge appearance="solid" count={42} /></div>
      <p className="catalogue-label">glass (stage)</p>
      <div className="catalogue-row" style={{ padding: 16, borderRadius: 18, background: "var(--sv-stage-bg)", ["--chip-fs" as string]: "13px" }}>
        <Badge size="stage" appearance="glass" icon={<ConversationsIcon size={12} />}><span>gpt-5.5 · high</span></Badge>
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
          <Badge size={size} tone="positive" dot>Connected</Badge><Badge size={size} tone="accent" appearance="solid" count={4} />
          <Badge size={size} appearance="outline" minWidth={size === "xs" ? "5.7em" : undefined}>Engine</Badge>
        </div>
      ))}
    </div>
  ),
};

/** Icon, dot, count, and a long label that wraps (a machine's hardware, a version) instead of running out of its row. */
export const Content: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row">
        <Badge tone="positive" icon={<CheckIcon />}>Allowed</Badge>
        <Badge size="sm" icon={<ConversationsIcon />}>3</Badge>
        <Badge tone="positive" size="sm" dot>Connected</Badge>
        <Badge tone="accent" appearance="solid" size="xs" count={3} />
      </div>
      <div style={{ width: 180 }}><Badge tone="accent" wrap>GPU · Apple M3 Max (40-core) · Metal</Badge></div>
    </div>
  ),
};
