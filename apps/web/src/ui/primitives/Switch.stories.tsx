import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Switch } from "./Switch";

/* The switch and its animation (ds-polish/switch.md). A, "spring + stretch", is the default and the recommendation; B
 * (Material 3's growing handle) and C (Radix Themes' quiet classic) are scoped alternatives to compare: the story's own
 * "Animation" toggle on Interactive and States, or all three at once in Compare. Click and hold one to see the press stretch. */
type Animation = "A · spring + stretch" | "B · grow (M3)" | "C · classic";
const SCOPE: Record<Animation, string | undefined> = { "A · spring + stretch": undefined, "B · grow (M3)": "grow", "C · classic": "classic" };
const ANIMATIONS = Object.keys(SCOPE) as Animation[];

const meta = {
  title: "Primitives/Switch",
  component: Switch,
  args: { checked: true, onChange: () => {}, "aria-label": "Thinking sound" },
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

function Scoped({ animation, children }: { animation: Animation; children: ReactNode }) {
  return <div data-sv-switch={SCOPE[animation]}>{children}</div>;
}

/** The story's own toggle between the three animations. */
function Picker({ value, onChange }: { value: Animation; onChange: (next: Animation) => void }) {
  return (
    <fieldset className="catalogue-row" style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
      <legend className="catalogue-label">Animation</legend>
      {ANIMATIONS.map((animation) => <label key={animation} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        <input type="radio" name="switch-animation" checked={value === animation} onChange={() => onChange(animation)} />{animation}
      </label>)}
    </fieldset>
  );
}

function Live({ size, initial = false }: { size?: "sm" | "md"; initial?: boolean }) {
  const [on, setOn] = useState(initial);
  return <Switch checked={on} onChange={setOn} size={size} aria-label="Thinking sound" />;
}

function InteractiveStory() {
  const [animation, setAnimation] = useState<Animation>(ANIMATIONS[0]);
  return <>
    <Picker value={animation} onChange={setAnimation} />
    <Scoped animation={animation}><div className="catalogue-row"><Live /><Live initial /><Live size="sm" /></div></Scoped>
  </>;
}
export const Interactive: Story = { render: () => <InteractiveStory /> };

function StatesStory() {
  const [animation, setAnimation] = useState<Animation>(ANIMATIONS[0]);
  return <>
    <Picker value={animation} onChange={setAnimation} />
    <Scoped animation={animation}>
      <div className="catalogue-row">
        <Switch checked onChange={() => {}} aria-label="On" />
        <Switch checked={false} onChange={() => {}} aria-label="Off" />
        <Switch checked disabled onChange={() => {}} aria-label="On, disabled" />
        <Switch checked={false} disabled onChange={() => {}} aria-label="Off, disabled" />
        <Switch checked size="sm" onChange={() => {}} aria-label="On, small" />
        <Switch checked={false} size="sm" onChange={() => {}} aria-label="Off, small" />
      </div>
    </Scoped>
  </>;
}
export const States: Story = { render: () => <StatesStory /> };

/** The three animations side by side, each live. Open decision for the human; A is the default. */
export const Compare: Story = {
  name: "Compare A / B / C",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "16px 24px", alignItems: "center" }}>
      {ANIMATIONS.map((animation) => <div key={animation} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{animation}{animation === ANIMATIONS[0] ? " (recommended)" : ""}</p>
        <Scoped animation={animation}><Live /></Scoped>
        <Scoped animation={animation}><div className="catalogue-row">
          <Switch checked onChange={() => {}} aria-label="On" /><Switch checked={false} onChange={() => {}} aria-label="Off" />
        </div></Scoped>
      </div>)}
    </div>
  ),
};

/** Pressed (held): A stretches the thumb toward its destination, B grows it, C does neither. */
export const Pressed: Story = {
  parameters: { pseudo: { hover: [".is-press"], active: [".is-press"] } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "16px 24px", alignItems: "center" }}>
      {ANIMATIONS.map((animation) => <div key={animation} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{animation}</p>
        <Scoped animation={animation}><Switch className="is-press" checked={false} onChange={() => {}} aria-label="Off, pressed" /></Scoped>
        <Scoped animation={animation}><Switch className="is-press" checked onChange={() => {}} aria-label="On, pressed" /></Scoped>
      </div>)}
    </div>
  ),
};
