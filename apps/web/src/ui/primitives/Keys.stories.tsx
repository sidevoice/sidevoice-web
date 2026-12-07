import type { Meta, StoryObj } from "@storybook/react-vite";
import { Keys } from "./Keys";

/* A shortcut as key caps, one per key. The room's own shortcuts draw it through its shortcuts table (ShortcutKeys, in the
 * call's tooltips: Product/Call/CallToolbar). */
const meta = {
  title: "Primitives/Keys",
  component: Keys,
  args: { combo: "⌃⌥M" },
} satisfies Meta<typeof Keys>;
export default meta;
type Story = StoryObj<typeof meta>;

export const KeyCaps: Story = {
  name: "Keys",
  render: () => (
    <div className="catalogue-row">
      <Keys combo="⌃⌥M" /><Keys combo="Ctrl+Shift+M" /><Keys combo="Right ⌥" how="hold" /><Keys combo="Space" /><Keys combo="⌘D" />
    </div>
  ),
};
