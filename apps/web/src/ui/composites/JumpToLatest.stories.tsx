import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { JumpToLatest } from "./JumpToLatest";

/* The way back to the newest line of a list that grows at its foot: an IconButton md circle secondary elevated with the down
 * arrow, and an accent StatusDot when something new came while the reader was away. Was two copies of the same markup, the
 * transcript's (MessageList) and the logs' (LogsViewer), styled by the transcript's stylesheet with its colour tokens borrowed by
 * the logs' box (T20). It floats over the foot of its positioned box; hidden, it keeps its place and cannot be reached. */
const meta = {
  title: "Composites/JumpToLatest",
  component: JumpToLatest,
  args: { shown: true, fresh: false, label: "Go to the end of the conversation", onJump: fn() },
  render: (args) => (
    <div style={{ position: "relative", width: 280, height: 140, border: "1px solid var(--sv-border)", borderRadius: 12, background: "var(--sv-bg-subtle)", ["--dot-ring" as string]: "var(--sv-bg-subtle)" }}>
      <JumpToLatest {...args} />
    </div>
  ),
} satisfies Meta<typeof JumpToLatest>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Something new came while the reader was scrolled up: the dot. */
export const SomethingNew: Story = { name: "Something new", args: { fresh: true } };

/** At the foot: hidden (faded out and down), out of the tab order. Toggle `shown` to see it rise in. */
export const Hidden: Story = { args: { shown: false } };
