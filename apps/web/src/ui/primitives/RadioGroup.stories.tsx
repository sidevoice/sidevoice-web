import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Radio, RadioGroup } from "./RadioGroup";
import { ChoiceCard } from "./Card";

/* One choice of a few, all in sight (WAI-ARIA radio group). The group is one stop for Tab, on the chosen item (the first when
 * none is); the arrow keys move to the next or previous item and choose it, round the ends, Home and End to the first and the
 * last, passing over what is disabled. Its items are Radio rows — the compact choice's ring and dot, a label, a line about it
 * — or ChoiceCards (a `value` each, and the group chooses). `disabled` on the group disables every item. */
const meta = {
  title: "Primitives/RadioGroup",
  component: RadioGroup,
  args: { label: "Which build runs the model", disabled: false, children: null },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Radio rows, one with a line about it and one that cannot be chosen here. Tab in, then use the arrows. */
export const Rows: Story = {
  render: function Render({ disabled }) {
    const [build, setBuild] = useState("auto");
    return <div style={{ maxWidth: 420 }}>
      <RadioGroup label="Which build runs the model" value={build} onValueChange={setBuild} disabled={disabled}>
        <Radio value="auto" description="The fastest this device can run: the graphics card's.">Automatic</Radio>
        <Radio value="gpu" description="Uses the graphics card. Fastest.">Graphics card</Radio>
        <Radio value="cpu" description="Slower, but runs anywhere.">Processor</Radio>
        <Radio value="npu" description="Not on this device: it has no neural engine." disabled>Neural engine</Radio>
      </RadioGroup>
    </div>;
  },
};

/** ChoiceCards as its items: the same keys, the cards' own look. */
export const Cards: Story = {
  render: function Render({ disabled }) {
    const [format, setFormat] = useState("card");
    return <RadioGroup label="Floating card style" value={format} onValueChange={setFormat} disabled={disabled}
      style={{ gridTemplateColumns: "repeat(3, minmax(0, 160px))", gap: 12 }}>
      <ChoiceCard value="card"><strong>Card</strong><br /><small>Its words and controls</small></ChoiceCard>
      <ChoiceCard value="pip"><strong>Picture</strong><br /><small>The call, small</small></ChoiceCard>
      <ChoiceCard value="avatar"><strong>Avatar</strong><br /><small>The creature alone</small></ChoiceCard>
    </RadioGroup>;
  },
};

/** Compact ChoiceCards in a popover's list, with their counts. */
export const CompactCards: Story = {
  render: function Render({ disabled }) {
    const [level, setLevel] = useState("all");
    const counts: Record<string, number> = { all: 1204, warn: 38, error: 3 };
    return <div style={{ width: 240 }}>
      <RadioGroup label="Level" value={level} onValueChange={setLevel} disabled={disabled}>
        {Object.entries(counts).map(([value, count]) => <ChoiceCard key={value} value={value} compact count={count}>{value === "all" ? "Everything" : value === "warn" ? "Warnings" : "Errors"}</ChoiceCard>)}
      </RadioGroup>
    </div>;
  },
};
