import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Segmented } from "./Segmented";
import { GeneralIcon, MachinesIcon, ModelsIcon } from "../icons/Icons";

/* Segmented picks one value of a few, all in sight (appearance, a floating card's corner, a log level). Switching panels is Tabs.
 * The chosen one wears the indicator: raised white with an edge of 3:1 against the well (T8b; white alone was 1.1:1, only its
 * shadow showed it). A pointer over another previews it with a neutral wash of the indicator's shape. */
const meta = {
  title: "Primitives/Segmented",
  component: Segmented,
  args: { label: "Appearance", value: "system", onChange: () => {}, items: [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] },
} satisfies Meta<typeof Segmented>;
export default meta;
type Story = StoryObj<typeof meta>;

const APPEARANCE = [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }];

function SegmentedDemo({ size, items = APPEARANCE, initial = "system", label = "Appearance" }: { size: "sm" | "md"; items?: { value: string; label: string; icon?: ReactNode; disabled?: boolean }[]; initial?: string; label?: string }) {
  const [value, setValue] = useState(initial);
  return <Segmented size={size} label={label} value={value} onChange={setValue} items={items} />;
}
export const SegmentedMedium: Story = { name: "Medium", render: () => <SegmentedDemo size="md" /> };
export const SegmentedSmall: Story = { name: "Small", render: () => <SegmentedDemo size="sm" /> };

/** The indicator's options, side by side and live, md and sm (open decision for the human). In the light theme, each one but
 *  today's has an edge of 3:1 or more against the well (#f3eefa), measured: raised white 3.2:1 (--sv-border-strong), accent-soft 3.1:1 (the
 *  accent at 55%), mustard 3.9:1 (the primary's ochre edge, darkened). The chosen words: the body's ink on white (16.8:1), the
 *  accent's text on its soft fill (8.9:1), the tonal's ochre on its cream (7.3:1). Grafito (dark, not reviewed yet) keeps its
 *  indicator as it was, about 1.2:1 against its well. */
const OPTIONS: { scope?: string; name: string }[] = [
  { scope: "white", name: "White (before): its shadow alone, 1.1:1" },
  { name: "Raised white, a 3:1 edge (default)" },
  { scope: "accent", name: "Accent-soft fill, accent edge and words" },
  { scope: "mustard", name: "Mustard: the primary's tonal, ochre edge" },
];

export const IndicatorOptions: Story = {
  name: "Indicator options",
  parameters: { catalogue: { width: 760 } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content max-content", gap: "18px 28px", alignItems: "center" }}>
      {OPTIONS.map((option) => <div key={option.name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{option.name}</p>
        <div data-sv-segmented={option.scope}><SegmentedDemo size="md" /></div>
        <div data-sv-segmented={option.scope}><SegmentedDemo size="sm" label="Runs on" initial="provider" items={[{ value: "local", label: "This device" }, { value: "provider", label: "Provider" }]} /></div>
      </div>)}
    </div>
  ),
};

/** Hover (a neutral wash the indicator's shape, the hairlines beside it gone), pressed (a firmer wash, .97) and the keyboard's
 *  ring, on the second segment of each; then a disabled one. */
export const States: Story = {
  parameters: { pseudo: { hover: [".is-hover .ui-segment:nth-of-type(2)", ".is-press .ui-segment:nth-of-type(2)"], active: [".is-press .ui-segment:nth-of-type(2)"], focusVisible: [".is-focus .ui-segment:nth-of-type(2)"] } },
  render: () => (
    <div className="catalogue-stack">
      {(["hover", "press", "focus"] as const).map((state) => <div key={state}>
        <p className="catalogue-label">{state === "press" ? "Pressed" : state === "focus" ? "Keyboard focus" : "Hover"}</p>
        <div className={`is-${state}`}><SegmentedDemo size="md" /></div>
      </div>)}
      <div><p className="catalogue-label">Disabled option (skipped by the arrows)</p>
        <SegmentedDemo size="md" items={[...APPEARANCE.slice(0, 2), { value: "dark", label: "Dark", disabled: true }]} /></div>
    </div>
  ),
};

/** With icons (16, 14 on sm) and a narrow well: the labels cut with an ellipsis rather than overflow (their names stay whole). */
export const IconsAndNarrow: Story = {
  name: "Icons and a narrow well",
  render: () => {
    const items = [{ value: "general", label: "General", icon: <GeneralIcon /> }, { value: "machines", label: "Machines", icon: <MachinesIcon /> }, { value: "models", label: "Models", icon: <ModelsIcon /> }];
    return (
      <div className="catalogue-stack">
        <SegmentedDemo size="md" label="Section" items={items} initial="general" />
        <SegmentedDemo size="sm" label="Section" items={items} initial="machines" />
        <div style={{ width: 220 }}><SegmentedDemo size="md" label="Runs on" items={[{ value: "local", label: "This device only" }, { value: "provider", label: "A provider's servers" }]} initial="local" /></div>
      </div>
    );
  },
};
