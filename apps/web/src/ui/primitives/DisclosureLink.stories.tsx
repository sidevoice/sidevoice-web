import type { Meta, StoryObj } from "@storybook/react-vite";
import { DisclosureLink } from "./DisclosureLink";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";

/* The quiet trigger of a disclosure, for help and explanations that change nothing (how to do something elsewhere, why, what is
 * sent, a failure's Details; secondary options that change something open from DisclosureButton): muted words underlined in a
 * hairline, the chevron after them turning to point up while what it opens shows, on the panel's own time. What it opens is
 * always a DisclosurePanel; each story draws the pair, wired by useDisclosure (its own ids, so the catalogue's light and dark
 * copies don't share one). The rule, with every place that uses either: Product › Disclosures › Triggers. */
const meta = {
  title: "Primitives/DisclosureLink",
  component: DisclosureLink,
  args: { open: false, controls: "", children: "How do I get a code?" },
  argTypes: { open: { control: false }, controls: { control: false } },
} satisfies Meta<typeof DisclosureLink>;
export default meta;
type Story = StoryObj<typeof meta>;

function Live({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const { buttonProps, panelProps } = useDisclosure({ defaultOpen });
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 480 }}>
      <DisclosureLink {...buttonProps}>How do I get a code?</DisclosureLink>
      <DisclosurePanel {...panelProps}><p>Run this on the machine you are pairing with, then paste its code here.</p></DisclosurePanel>
    </div>
  );
}
/** Shut, its chevron down: press it. */
export const Closed: Story = { render: () => <Live /> };
/** Open, its chevron up, its panel under it. */
export const Open: Story = { render: () => <Live defaultOpen /> };
