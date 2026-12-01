import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThisComputerIcon } from "./Icons";
import { StatusDot, type StatusDotKind } from "./StatusDot";

const AGENT: StatusDotKind[] = ["listening", "speaking", "working", "attention", "muted", "idle", "offline"];
const STATUS: StatusDotKind[] = ["connected", "disconnected", "attention", "error"];
const KINDS: StatusDotKind[] = [...AGENT, "connected", "disconnected", "error", "accent"];

const meta = {
  title: "Primitives/StatusDot",
  component: StatusDot,
  args: { kind: "listening", size: "md" },
  argTypes: { kind: { control: "select", options: KINDS }, size: { control: "inline-radio", options: ["xs", "sm", "md", "lg"] }, live: { control: "inline-radio", options: [false, "blink", "pulse"] } },
} satisfies Meta<typeof StatusDot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Two families and a mark. An agent's state (scheme E). A live state's meaning (components/ui/status.ts, the
 *  operator's rule): grey not connected, green connected, amber needs attention (mostaza with an inset edge in the
 *  warning's ink, for 3:1 on white), red errors only. The accent means new, never a state. 10–12px dots get a light from
 *  above. Never alone: words say the same. */
export const Kinds: Story = {
  render: () => (
    <div className="catalogue-stack">
      {([["agent states", AGENT], ["live states (status)", STATUS], ["new", ["accent"] as StatusDotKind[]]] as const).map(([label, kinds]) => (
        <div key={label} className="catalogue-stack" style={{ gap: 8 }}>
          <p className="catalogue-label">{label}</p>
          {(["xs", "sm", "md", "lg"] as const).map((size) => (
            <div key={size} className="catalogue-row"><span className="catalogue-label" style={{ width: 32, margin: 0 }}>{size}</span>{kinds.map((kind) => <StatusDot key={kind} kind={kind} size={size} title={kind} />)}</div>
          ))}
        </div>
      ))}
    </div>
  ),
};

/** Working blinks (1.2s); a live listening dot may pulse (a ring that grows and fades). Both still under reduced motion. The
 *  ring is the ground behind the dot, drawn as a shadow so the dot keeps its size. */
export const LiveAndRing: Story = {
  render: () => (
    <div className="catalogue-row" style={{ gap: 24 }}>
      <span className="catalogue-row"><StatusDot kind="working" size="lg" live="blink" /> working</span>
      <span className="catalogue-row"><StatusDot kind="listening" size="lg" live="pulse" /> listening</span>
      <span style={{ position: "relative", display: "inline-grid", placeItems: "center", width: 32, height: 32, borderRadius: 10, background: "var(--sv-accent-soft)", ["--dot-ring" as string]: "var(--sv-accent-soft)" }}>
        <ThisComputerIcon size={18} /><StatusDot kind="connected" size="sm" ring style={{ position: "absolute", bottom: -2, right: -3 }} />
      </span>
    </div>
  ),
};
