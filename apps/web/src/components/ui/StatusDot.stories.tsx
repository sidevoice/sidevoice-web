import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThisComputerIcon } from "./Icons";
import { StatusDot, type StatusDotKind } from "./StatusDot";

const KINDS: StatusDotKind[] = ["listening", "speaking", "working", "attention", "muted", "idle", "offline", "positive", "warning", "danger", "accent"];

const meta = {
  title: "Primitives/StatusDot",
  component: StatusDot,
  args: { kind: "listening", size: "md" },
  argTypes: { kind: { control: "select", options: KINDS }, size: { control: "inline-radio", options: ["xs", "sm", "md", "lg"] }, live: { control: "inline-radio", options: [false, "blink", "pulse"] } },
} satisfies Meta<typeof StatusDot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The state colours (scheme E) and the tones; 10–12px dots get a light from above. Never alone: words say the same. */
export const Kinds: Story = {
  render: () => (
    <div className="catalogue-stack">
      {(["xs", "sm", "md", "lg"] as const).map((size) => (
        <div key={size} className="catalogue-row"><span className="catalogue-label" style={{ width: 32, margin: 0 }}>{size}</span>{KINDS.map((kind) => <StatusDot key={kind} kind={kind} size={size} title={kind} />)}</div>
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
        <ThisComputerIcon size={18} /><StatusDot kind="positive" size="sm" ring style={{ position: "absolute", bottom: -2, right: -3 }} />
      </span>
    </div>
  ),
};
