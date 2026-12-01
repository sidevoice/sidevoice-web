import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Chip } from "./Chip";
import { TranscriptionIcon } from "../icons/Icons";

const meta = {
  title: "Primitives/Chip",
  component: Chip,
  args: { children: "Connector", size: "md" },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md"] }, pressed: { control: "boolean" }, count: { control: "number" } },
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

function Toggle({ name, count, size, on = false }: { name: string; count?: number; size?: "sm" | "md"; on?: boolean }) {
  const [pressed, setPressed] = useState(on);
  return <Chip size={size} pressed={pressed} count={count} onClick={() => setPressed(!pressed)}>{name}</Chip>;
}

export const Playground: Story = { args: { pressed: false, count: 12 } };

/** A toggle chip: press it — the check grows in (160ms, easing out) and goes faster (110ms). Off is raised by a hue hairline
 *  and the control shadow; on is flat in its hue. */
export const Toggles: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row"><Toggle name="App" count={812} on /><Toggle name="Connector" count={96} /><Toggle name="Core" count={4} /></div>
      <div className="catalogue-row"><Toggle size="sm" name="App" count={812} /><Toggle size="sm" name="Connector" count={96} on /><Toggle size="sm" name="Core" /></div>
    </div>
  ),
};

/** Applied filters, as tokens that come off: the chip is a span, its × the one control ("Remove Connector"); Backspace on a
 *  × removes it and moves focus to the one before. */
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
