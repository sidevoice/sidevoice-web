import type { Meta, StoryObj } from "@storybook/react-vite";
import { DescriptionItem, DescriptionList } from "./DescriptionList";

/* Terms and their values, read as a list of so many items. "columns" (default): each term beside its value, the terms' column
 * as wide as its longest, in the small size — a sheet of facts. "stacked": each term over its value as a small muted heading —
 * a recap whose values are long. A long value wraps rather than overflow. `translate="no"` on a value that is a name or a
 * code. */
const meta = {
  title: "Primitives/DescriptionList",
  component: DescriptionList,
  args: { layout: "columns" },
  argTypes: { layout: { control: "inline-radio", options: ["columns", "stacked"] } },
} satisfies Meta<typeof DescriptionList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A model's sheet. */
export const Columns: Story = {
  render: (args) => <div style={{ maxWidth: 420 }}><DescriptionList {...args}>
    <DescriptionItem term="Model" translate="no">whisper-small</DescriptionItem>
    <DescriptionItem term="Size">142 MB on this device</DescriptionItem>
    <DescriptionItem term="Languages">English, Spanish, German, French, Italian, Portuguese, Japanese and 92 more</DescriptionItem>
    <DescriptionItem term="Runs on">This computer's graphics card</DescriptionItem>
  </DescriptionList></div>,
};

/** A report's recap: what will be sent. */
export const Stacked: Story = {
  args: { layout: "stacked" },
  render: (args) => <div style={{ maxWidth: 420 }}><DescriptionList {...args}>
    <DescriptionItem term="What happened">The voice service stopped while a turn was being sent.</DescriptionItem>
    <DescriptionItem term="Version" translate="no">0.35.0 (nightly 2026-12-03)</DescriptionItem>
    <DescriptionItem term="System">Linux · x86_64 · 16 cores</DescriptionItem>
  </DescriptionList></div>,
};
