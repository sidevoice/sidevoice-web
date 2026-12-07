import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Segmented } from "./Segmented";
import { GeneralIcon, MachinesIcon, ModelsIcon } from "../icons/Icons";

/* Segmented picks one value of a few, all in sight (appearance, a floating card's corner, a log level). Switching panels is Tabs.
 * The chosen one wears the indicator: the raised white, lifted off the well by its shadow, the chosen words in the full ink
 * (decided 2026-12-03). A pointer over another previews it with a neutral wash of the indicator's shape. The indicator can be
 * dragged (operator, 2026-12-03): pressed on the chosen segment it gives a little, moved it follows the pointer along the row
 * (the segment it is over takes the chosen words' ink), let go it snaps to the nearest segment on its spring and chooses it —
 * at once under reduced motion; a click and the arrow keys choose as before. */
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
/** Click a segment, or drag the indicator. */
export const SegmentedMedium: Story = { name: "Medium", render: () => <SegmentedDemo size="md" /> };
export const SegmentedSmall: Story = { name: "Small", render: () => <SegmentedDemo size="sm" /> };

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
