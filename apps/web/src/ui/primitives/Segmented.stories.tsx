import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Segmented } from "./Segmented";

/* Segmented picks one value of a few, all in sight (appearance, a floating card's corner, a log level). Switching panels is Tabs. */
const meta = {
  title: "Primitives/Segmented",
  component: Segmented,
  args: { label: "Appearance", value: "system", onChange: () => {}, items: [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] },
} satisfies Meta<typeof Segmented>;
export default meta;
type Story = StoryObj<typeof meta>;

function SegmentedDemo({ size }: { size: "sm" | "md" }) {
  const [theme, setTheme] = useState("system");
  return <Segmented size={size} label="Appearance" value={theme} onChange={setTheme} items={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />;
}
export const SegmentedMedium: Story = { name: "Medium", render: () => <SegmentedDemo size="md" /> };
export const SegmentedSmall: Story = { name: "Small", render: () => <SegmentedDemo size="sm" /> };
