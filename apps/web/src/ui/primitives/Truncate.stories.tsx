import type { Meta, StoryObj } from "@storybook/react-vite";
import { Truncate } from "./Truncate";

/* One line its own CSS cuts short with an ellipsis: while it is cut, its whole text in a Tooltip (hover, or keyboard focus:
 * cut short on its own, it takes a Tab stop for it); not cut, no tooltip and no Tab stop. Inside a control the control keeps
 * the focus. Narrow the frame to watch it cross the line. */
const meta = {
  title: "Primitives/Truncate",
  component: Truncate,
  args: { children: <span />, text: undefined },
  parameters: { layout: "padded" },
} satisfies Meta<typeof Truncate>;
export default meta;
type Story = StoryObj<typeof meta>;

const line = { display: "block", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } as const;

/** Cut (180px) and whole (no limit): only the cut one has a tooltip. */
export const CutAndWhole: Story = {
  render: () => <div className="catalogue-stack">
    <Truncate><span style={{ ...line, maxWidth: 180 }}>Ruben's MacBook Pro (Living room, 2024)</span></Truncate>
    <Truncate><span style={line}>NUC</span></Truncate>
  </div>,
};

/** What the tooltip says can be more than the line's words: a value and its detail. */
export const WithText: Story = {
  render: () => <Truncate text="whisper-large-v3-turbo · on this device"><span style={{ ...line, maxWidth: 160 }}>whisper-large-v3-turbo</span></Truncate>,
};
