import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { ThisComputerIcon } from "../icons/Icons";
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

/** Two families and a mark. An agent's state (scheme E). A live state's meaning (ui/primitives/status.ts, the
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

/** Every dot of the app, as the product places it. Was nine hand-made dots, each with its own class, size and ring (T20): the
 *  conversations' state dot on an avatar and on a card (`.state-dot`, 12 and 10px with a border for a ring), the transcript's
 *  working dot (the same class again), the join's step (`.join-status-dot`, its own pulse), the floating card's unread mark
 *  (`.card-unread`), its picker's dots (`.person-state .dot`) and its state line's resting dot (`.card-state i`, 7px), plus a
 *  screen-lock dot nothing ever mounted. Now each is a StatusDot; only where it sits is its caller's. The unread mark is the
 *  only one that says something no words beside it say, so it is the only one with a `label`. */
export const InTheProduct: Story = {
  name: "In the product",
  render: () => {
    const avatar = (ground: string, dot: ReactNode, radius = "50%") => (
      <span style={{ position: "relative", display: "inline-block", width: 40, height: 40, borderRadius: radius, background: ground, ["--dot-ring" as string]: "var(--sv-surface)" }}>{dot}</span>
    );
    return (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(120px, max-content) minmax(0, 1fr)", gap: "16px 24px", alignItems: "center" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>Conversation avatar · sm, ringed</p>
        <div className="catalogue-row">{(["listening", "working", "attention", "idle", "offline"] as const).map((kind) =>
          <span key={kind}>{avatar("var(--sv-accent-soft)", <StatusDot kind={kind} size="sm" ring live={kind === "working" ? "blink" : false} style={{ position: "absolute", right: 1, bottom: 1 }} />)}</span>)}</div>
        <p className="catalogue-label" style={{ margin: 0 }}>Conversation card · xs, ringed</p>
        <div className="catalogue-row">{(["connected", "working"] as const).map((kind) =>
          <span key={kind}>{avatar("var(--sv-accent-soft)", <StatusDot kind={kind} size="xs" ring live={kind === "working" ? "blink" : false} style={{ position: "absolute", right: -1, bottom: -1 }} />, "30%")}</span>)}</div>
        <p className="catalogue-label" style={{ margin: 0 }}>In a line of words · sm</p>
        <div className="catalogue-stack" style={{ gap: 8 }}>
          <span className="catalogue-row" style={{ gap: 7 }}><StatusDot kind="working" size="sm" live="blink" />Working…</span>
          <span className="catalogue-row" style={{ gap: 6 }}><StatusDot kind="accent" size="sm" live="blink" />Joining the conversation…</span>
          <span className="catalogue-row" style={{ gap: 6 }}><StatusDot kind="idle" size="sm" />Resting</span>
        </div>
        <p className="catalogue-label" style={{ margin: 0 }}>Unread · xs, named</p>
        <span className="catalogue-row" style={{ gap: 6 }}>sidevoice-web<StatusDot kind="attention" size="xs" label="Unread message" /></span>
        <p className="catalogue-label" style={{ margin: 0 }}>Machine · on its icon, md beside its state</p>
        <div className="catalogue-row" style={{ gap: 20 }}>
          <span style={{ position: "relative", display: "inline-flex", ["--dot-ring" as string]: "var(--sv-bg)" }}><ThisComputerIcon size={18} /><StatusDot kind="connected" size="sm" ring style={{ position: "absolute", bottom: -2, right: -3 }} /></span>
          <span className="catalogue-row" style={{ gap: 6 }}><StatusDot kind="connected" size="md" />Running</span>
        </div>
      </div>
    );
  },
};
