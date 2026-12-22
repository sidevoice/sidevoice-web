import type { Meta, StoryObj } from "@storybook/react-vite";
import { BackIcon } from "../icons/Icons";
import { Button } from "./Button";
import { ActionBar, NumberedSteps, ProgressSteps } from "./Setup";
import { Snippet } from "./Snippet";
import { Text } from "./Text";

/* The pieces of a flow that goes step by step: where it stands (ProgressSteps), a step's footer (ActionBar) and the things
 * to do elsewhere, in order (NumberedSteps). */
const meta = {
  title: "Primitives/Setup",
  component: ProgressSteps,
  args: { label: "Setup progress", steps: ["Basics", "Permissions", "Where you work", "Agents", "Setup", "Ready"], current: 2 },
} satisfies Meta<typeof ProgressSteps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Progress: Story = {};
/** Everything done: the last part mustard, drawn in once. */
export const ProgressComplete: Story = { args: { current: 5, complete: true } };

/** A step's footer: Back on the start edge, the quiet way on, the one primary; then a primary that waits. */
export const Actions: Story = {
  render: () => <div style={{ display: "grid", gap: 16, maxWidth: 560 }}>
    {[false, true].map((waiting) => <ActionBar key={String(waiting)} single>
      <Button variant="ghost" tone="neutral" data-bar="back"><BackIcon /><Text as="span" data-bar="back-label">Back</Text></Button>
      <Button variant="ghost" tone="neutral" data-bar="quiet">Skip for now</Button>
      <Button variant="primary" waiting={waiting} disabled={waiting}>Continue</Button>
    </ActionBar>)}
  </div>,
};

export const Numbered: Story = {
  render: () => <div style={{ maxWidth: 480 }}><NumberedSteps>
    <><Text>On the machine where your agents run, install Sidevoice:</Text><Snippet text="npx sidevoice install" label="Copy command" /></>
    <><Text>Then print a pairing code and paste it here:</Text><Snippet text="npx sidevoice pair-device" label="Copy command" /></>
  </NumberedSteps></div>,
};
