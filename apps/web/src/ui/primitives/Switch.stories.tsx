import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { useState, type ReactNode } from "react";
import { Switch } from "./Switch";

/* The switch and its animation (ds-polish/switch.md, T8b). A, "spring + stretch", is the default and the recommendation: its
 * thumb rests a little smaller off and grows to full size as it travels on. B (Material 3's growing handle) is the scoped
 * alternative to compare, its thumb off a bit bigger than before (.8), with or without its check. C (classic) was dropped
 * (operator, 2026-12-01). The story's own args choose: `animation` (A or B) and `tick` (B's check), in the Controls panel
 * or the toggles above Interactive and States; Compare shows them all at once. Click and hold one to see the press; drag its
 * thumb across (operator, 2026-12-03): it follows the pointer, the track says which side it would land on, and let go it lands
 * on the nearer side — a click, Space and Enter toggle it as before. */
type Animation = "A · spring + stretch" | "B · grow (M3)";
const SCOPE: Record<Animation, string | undefined> = { "A · spring + stretch": undefined, "B · grow (M3)": "grow" };
const ANIMATIONS = Object.keys(SCOPE) as Animation[];

type LookArgs = { animation: Animation; tick: boolean };

const meta = {
  title: "Primitives/Switch",
  component: Switch,
  args: { checked: true, onChange: () => {}, "aria-label": "Thinking sound" },
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The comparison's scope: B's `data-sv-switch`, and its check off where `tick` is false (A has none either way). */
function Scoped({ animation, tick = true, children }: { animation: Animation; tick?: boolean; children: ReactNode }) {
  const scope = SCOPE[animation];
  return <div data-sv-switch={scope} data-sv-switch-check={scope && !tick ? "off" : undefined}>{children}</div>;
}

/** The story's own toggles, bound to its args (the Controls panel shows the same two): the story reads and updates them
 *  (useArgs is a story hook, so it is called in the story's render and handed down). */
function Picker({ animation, tick, update }: LookArgs & { update: (next: Partial<LookArgs>) => void }) {
  return (
    <fieldset className="catalogue-row" style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
      <legend className="catalogue-label">Animation</legend>
      {ANIMATIONS.map((option) => <label key={option} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        <input type="radio" name="switch-animation" checked={animation === option} onChange={() => update({ animation: option })} />{option}
      </label>)}
      <label style={{ display: "inline-flex", gap: 6, alignItems: "center", opacity: SCOPE[animation] ? 1 : .5 }}>
        <input type="checkbox" checked={tick} disabled={!SCOPE[animation]} onChange={(event) => update({ tick: event.currentTarget.checked })} />B&apos;s tick
      </label>
    </fieldset>
  );
}

const LOOK_ARGS = {
  args: { animation: ANIMATIONS[0], tick: true } as never,
  argTypes: {
    animation: { control: "inline-radio", options: ANIMATIONS, description: "Catalogue only: A (default) or B, scoped by data-sv-switch." },
    tick: { control: "boolean", description: "Catalogue only: B's check in its thumb (data-sv-switch-check). A never shows one." },
    checked: { table: { disable: true } }, onChange: { table: { disable: true } }, size: { table: { disable: true } },
  } as never,
};

function Live({ size, initial = false }: { size?: "sm" | "md"; initial?: boolean }) {
  const [on, setOn] = useState(initial);
  return <Switch checked={on} onChange={setOn} size={size} aria-label="Thinking sound" />;
}

/** Click them, or drag their thumbs. */
export const Interactive: Story = {
  ...LOOK_ARGS,
  render: function Render() {
    const [{ animation, tick }, update] = useArgs<LookArgs>();
    return <>
      <Picker animation={animation} tick={tick} update={update} />
      <Scoped animation={animation} tick={tick}><div className="catalogue-row"><Live /><Live initial /><Live size="sm" /><Live size="sm" initial /></div></Scoped>
    </>;
  },
};

export const States: Story = {
  ...LOOK_ARGS,
  render: function Render() {
    const [{ animation, tick }, update] = useArgs<LookArgs>();
    return <>
      <Picker animation={animation} tick={tick} update={update} />
      <Scoped animation={animation} tick={tick}>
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
  },
};

/** Every option side by side, each live: A, and B with and without its check. Open decision for the human; A is the default. */
const OPTIONS: { name: string; animation: Animation; tick: boolean }[] = [
  { name: "A · spring + stretch (recommended)", animation: "A · spring + stretch", tick: true },
  { name: "B · grow (M3), with its tick", animation: "B · grow (M3)", tick: true },
  { name: "B · grow (M3), without", animation: "B · grow (M3)", tick: false },
];

export const Compare: Story = {
  name: "Compare A / B",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "16px 24px", alignItems: "center" }}>
      {OPTIONS.map((option) => <div key={option.name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{option.name}</p>
        <Scoped animation={option.animation} tick={option.tick}><div className="catalogue-row"><Live /><Live size="sm" /></div></Scoped>
        <Scoped animation={option.animation} tick={option.tick}><div className="catalogue-row">
          <Switch checked onChange={() => {}} aria-label="On" /><Switch checked={false} onChange={() => {}} aria-label="Off" />
        </div></Scoped>
      </div>)}
    </div>
  ),
};

/** Pressed (held): A stretches the thumb toward its destination; B grows it. */
export const Pressed: Story = {
  parameters: { pseudo: { hover: [".is-press"], active: [".is-press"] } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "16px 24px", alignItems: "center" }}>
      {OPTIONS.map((option) => <div key={option.name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{option.name}</p>
        <Scoped animation={option.animation} tick={option.tick}><Switch className="is-press" checked={false} onChange={() => {}} aria-label="Off, pressed" /></Scoped>
        <Scoped animation={option.animation} tick={option.tick}><Switch className="is-press" checked onChange={() => {}} aria-label="On, pressed" /></Scoped>
      </div>)}
    </div>
  ),
};
