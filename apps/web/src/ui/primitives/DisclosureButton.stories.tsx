import type { Meta, StoryObj } from "@storybook/react-vite";
import { DisclosureButton } from "./DisclosureButton";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";

/* The trigger of a disclosure for secondary options that change something (a field, a choice, the steps by hand; help that
 * changes nothing opens from DisclosureLink): a ghost sm button, its chevron at the end turning to point up while what it
 * opens shows, on the panel's own time, landing on the snappy spring. What it opens is always a DisclosurePanel (Primitives › DisclosurePanel); each story
 * draws the pair, wired by useDisclosure (its own ids, so the catalogue's light and dark copies don't share one). */
const meta = {
  title: "Primitives/DisclosureButton",
  component: DisclosureButton,
  args: { open: false, controls: "", children: "I'll do it myself" },
  argTypes: { open: { control: false }, controls: { control: false } },
} satisfies Meta<typeof DisclosureButton>;
export default meta;
type Story = StoryObj<typeof meta>;

function Live({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const { buttonProps, panelProps } = useDisclosure({ defaultOpen });
  return (
    <div style={{ display: "grid", maxWidth: 480 }}>
      <DisclosureButton {...buttonProps} style={{ justifySelf: "start" }}>I'll do it myself</DisclosureButton>
      <DisclosurePanel {...panelProps}><p>The steps, by hand.</p></DisclosurePanel>
    </div>
  );
}
/** Shut, its chevron down: press it. */
export const Closed: Story = { render: () => <Live /> };
/** Open, its chevron up, its panel under it. */
export const Open: Story = { render: () => <Live defaultOpen /> };
