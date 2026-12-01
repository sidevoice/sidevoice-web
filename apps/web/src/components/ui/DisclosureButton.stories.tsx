import type { Meta, StoryObj } from "@storybook/react-vite";
import { DisclosureButton } from "./DisclosureButton";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";

/* The trigger of a disclosure: a ghost sm button, its chevron at the end turning to point up while what it opens shows, on
 * the panel's own time and curve. What it opens is always a DisclosurePanel (Primitives › DisclosurePanel). */
const meta = {
  title: "Primitives/DisclosureButton",
  component: DisclosureButton,
  args: { open: false, controls: "ds-disclosure", children: "I'll do it myself" },
} satisfies Meta<typeof DisclosureButton>;
export default meta;
type Story = StoryObj<typeof meta>;

function Live() {
  const { buttonProps, panelProps } = useDisclosure({ id: "ds-disclosure-live" });
  return (
    <div style={{ display: "grid", maxWidth: 480 }}>
      <DisclosureButton {...buttonProps} style={{ justifySelf: "start" }}>I'll do it myself</DisclosureButton>
      <DisclosurePanel {...panelProps}><p>The steps, by hand.</p></DisclosurePanel>
    </div>
  );
}
export const Interactive: Story = { render: () => <Live /> };
export const Closed: Story = {};
export const Open: Story = { args: { open: true } };
