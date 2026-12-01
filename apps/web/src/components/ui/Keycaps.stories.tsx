import type { Meta, StoryObj } from "@storybook/react-vite";
import { Keys, ShortcutKeys } from "./Keycaps";
// Keys is a primitive whose CSS lives in Settings' stylesheet (web#530).
import "../../features/settings/settings.css";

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
      <Keys combo="⌃⌥M" /><Keys combo="Ctrl+Shift+M" /><Keys combo="Right ⌥" how="hold" /><Keys combo="Space" /><ShortcutKeys id="mute" />
    </div>
  ),
};
