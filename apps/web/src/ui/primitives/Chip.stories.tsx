import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type CSSProperties } from "react";
import { Chip } from "./Chip";
import { TranscriptionIcon } from "../icons/Icons";

/* A pressable pill (T30): a filter turned on or off, or one applied that comes off. At rest it is raised as the secondary
 * Button is — its surface, a hue hairline, a whisper of depth (a bottom shade in light, a top highlight in Grafito) and the
 * control shadow; hovered, the secondary's hover surface and a firmer hairline; pressed, it sinks (.97, an inner shade). On,
 * it is flat in its hue: the accent's soft fill, an inset accent edge, and a check that pops in on the snappy spring. The ×
 * of one that comes off has its own hover and press, a wash of the chip's ink. The keyboard's ring is the one ring (T15),
 * only after keys. In use: the logs' filters (Product/Crash reports/LogControls › Chips, in the viewer). */
const meta = {
  title: "Primitives/Chip",
  component: Chip,
  args: { children: "Connector", size: "md" },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md"] }, pressed: { control: "boolean" }, count: { control: "number" } },
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

function Toggle({ name, count, size, on = false, style }: { name: string; count?: number; size?: "sm" | "md"; on?: boolean; style?: CSSProperties }) {
  const [pressed, setPressed] = useState(on);
  return <Chip size={size} pressed={pressed} count={count} style={pressed ? undefined : style} onClick={() => setPressed(!pressed)}>{name}</Chip>;
}

export const Playground: Story = { args: { pressed: false, count: 12 } };

/** A toggle chip: press it — the check's slot grows in (160ms, easing out) while the check pops in from .6 on the snappy
 *  spring, and both go faster (110ms, easing in). Off is raised; on is flat in its hue. */
export const Toggles: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row"><Toggle name="App" count={812} on /><Toggle name="Connector" count={96} /><Toggle name="Core" count={4} /></div>
      <div className="catalogue-row"><Toggle size="sm" name="App" count={812} /><Toggle size="sm" name="Connector" count={96} on /><Toggle size="sm" name="Core" /></div>
    </div>
  ),
};

/** Applied filters, as tokens that come off: the chip is a span, its × the one control ("Remove Connector"), with a hover and
 *  a press of its own; Backspace on a × removes it and moves focus to the one before. */
export const Removable: Story = {
  render: function Render() {
    const [chips, setChips] = useState(["Errors", "Connector", "Core"]);
    return (
      <div className="catalogue-row" role="group" aria-label="Filters on">
        {chips.map((name) => <Chip key={name} size="sm" selected onRemove={() => setChips(chips.filter((other) => other !== name))} removeLabel={`Remove ${name}`}>{name}</Chip>)}
        {chips.length === 0 && <span className="muted">All removed.</span>}
      </div>
    );
  },
};

export const States: Story = {
  render: () => (
    <div className="catalogue-row">
      <Chip>Rest</Chip><Chip pressed>Pressed</Chip><Chip icon={<TranscriptionIcon />}>With icon</Chip><Chip disabled>Disabled</Chip><Chip pressed disabled>On, disabled</Chip>
    </div>
  ),
};

/* Every kind of chip in every interaction state, side by side. Hover, press and focus are forced by
 * storybook-addon-pseudo-states on the cells that name them (a press is also a hover: the press is gated on :hover:active),
 * so what shows is the stylesheet's own; on a token that comes off they land on its ×, its one control. */
const KINDS = [
  { name: "off", props: { pressed: false, count: 96 } },
  { name: "on", props: { pressed: true, count: 96 } },
  { name: "with icon", props: { icon: <TranscriptionIcon /> } },
  { name: "comes off", props: { selected: true, onRemove: () => {}, removeLabel: "Remove Connector" } },
] as const;
const INTERACTIONS = ["rest", "hover", "press", "focus", "disabled"] as const;

export const InteractionStates: Story = {
  name: "Hover, press, focus",
  // The addon sets a state on what a selector finds, not inside it: a token that comes off has it set on its ×.
  parameters: { pseudo: {
    hover: [".is-hover:not([data-removable])", "[data-removable].is-hover .ui-chip-remove"],
    active: [".is-press:not([data-removable])", "[data-removable].is-press .ui-chip-remove"],
    focusVisible: [".is-focus:not([data-removable])", "[data-removable].is-focus .ui-chip-remove"],
  } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `max-content repeat(${INTERACTIONS.length}, max-content)`, gap: "12px 16px", alignItems: "center" }}>
      <span />
      {INTERACTIONS.map((state) => <p key={state} className="catalogue-label" style={{ margin: 0 }}>{state}</p>)}
      {KINDS.map(({ name, props }) => <div key={name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
        {INTERACTIONS.map((state) => <span key={state}>
          {name === "comes off" && state === "disabled" ? <span className="catalogue-label">—</span>
            : <Chip {...props} size="sm" className={state === "press" ? "is-hover is-press" : `is-${state}`} disabled={state === "disabled"}>Connector</Chip>}
        </span>)}
      </div>)}
    </div>
  ),
};

/* What option B would add: a whisper of the brand's hue down the chip (a transparent top to 4% at the foot), over the rest
 * fill, so hover and press still show through. Off chips only: on stays flat in its hue. */
const WHISPER: CSSProperties = { backgroundImage: "linear-gradient(180deg, transparent, color-mix(in srgb, var(--sv-accent) 4%, transparent))" };

/** Decision for the human: the chip at rest. A (shipped): raised as the secondary Button, flat — a hue hairline, its whisper
 *  of depth and the control shadow; R1 §4.3 counts a gradient on a light fill as too much ("looks dirty"). B: the same with a
 *  4% gradient of the accent down it (a specimen here, not in the stylesheet). Press them: on is flat in its hue either way. */
export const RestDepthOptions: Story = {
  name: "Rest depth options",
  render: () => (
    <div className="catalogue-stack">
      <div><p className="catalogue-label">A · flat, raised (shipped)</p>
        <div className="catalogue-row"><Toggle name="App" count={812} /><Toggle name="Connector" count={96} on /><Toggle name="Core" count={4} /><Toggle size="sm" name="Errors" /></div></div>
      <div><p className="catalogue-label">B · + a 4% gradient of the accent</p>
        <div className="catalogue-row"><Toggle name="App" count={812} style={WHISPER} /><Toggle name="Connector" count={96} on style={WHISPER} /><Toggle name="Core" count={4} style={WHISPER} /><Toggle size="sm" name="Errors" style={WHISPER} /></div></div>
    </div>
  ),
};
