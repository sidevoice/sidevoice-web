import type { Meta, StoryObj } from "@storybook/react-vite";
import { Heading, type HeadingLevel } from "./Heading";
import { Text } from "./Text";
import { Button } from "./Button";

/* A heading: `level` is its place in the page's outline (what assistive technology lists and jumps by), `size` its look, a step
 * of the type scale, chosen apart (without it, its level's: 2xl down to xs for h1 to h6). Semibold in the theme's text, where its
 * size says no more. `focusTarget`: focus is moved to it as the page changes under the person (a step's title), so it is read
 * out; reachable by script, not by Tab, and no ring. */
const meta = {
  title: "Primitives/Heading",
  component: Heading,
  args: { level: 2, children: "Pick a voice" },
  argTypes: {
    level: { control: "select", options: [1, 2, 3, 4, 5, 6] },
    size: { control: "select", options: [undefined, "2xl", "xl", "lg", "md", "sm", "xs"] },
  },
} satisfies Meta<typeof Heading>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Each level at its own size. */
export const Levels: Story = {
  render: () => <div style={{ display: "grid", gap: 10 }}>
    {([1, 2, 3, 4, 5, 6] as HeadingLevel[]).map((level) => <Heading key={level} level={level}>h{level} · Transcription</Heading>)}
  </div>,
};

/** Its size apart from its level: a dialog's step title is an h2 at 2xl; a list's heading in a section an h4 at md. */
export const SizeApartFromLevel: Story = {
  render: () => <div style={{ display: "grid", gap: 16, maxWidth: 420 }}>
    <div><Heading level={2} size="2xl">Pick a voice</Heading><Text tone="muted">You can change it later in Settings.</Text></div>
    <div><Heading level={4} size="md">Agents on this machine</Heading><Text size="sm">Claude Code · Codex</Text></div>
  </div>,
};

/** A focus target: press the button and focus moves to the title (read out, no ring). */
export const FocusTarget: Story = {
  render: function Render() {
    let title: HTMLHeadingElement | null = null;
    return <div style={{ display: "grid", gap: 12, justifyItems: "start" }}>
      <Heading level={2} size="xl" focusTarget ref={(node) => { title = node; }}>You're ready</Heading>
      <Button variant="secondary" onClick={() => title?.focus()}>Move focus to the title</Button>
    </div>;
  },
};
