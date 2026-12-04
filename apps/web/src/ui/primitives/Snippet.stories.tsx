import type { Meta, StoryObj } from "@storybook/react-vite";
import { Snippet } from "./Snippet";

/* Something to copy as it is, for a terminal or a config file: a command or a file's lines, in monospace. It wraps,
 * and scrolls once tall; its copy button (Primitives/CopyButton) stays at the top right, as tall as the first line. */
const meta = {
  title: "Primitives/Snippet",
  component: Snippet,
  args: { text: "curl -fsSL https://sidevoice.ai/install.sh | sh" },
  argTypes: { feedback: { control: "inline-radio", options: [undefined, "copied", "failed"] } },
  // Room above for the Copied tooltip, below for Select and copy.
  decorators: [(Story) => <div style={{ maxWidth: 520, paddingBlock: 40 }}><Story /></div>],
} satisfies Meta<typeof Snippet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Command: Story = {};
export const Copied: Story = { args: { feedback: "copied" } };
export const Failed: Story = { args: { feedback: "failed" } };

// One line too long for the box: it wraps (a path or a flag may break anywhere), and the button holds the first line.
const LONG_COMMAND = "curl -fsSL https://sidevoice.ai/install.sh | sh -s -- --channel beta --prefix \"$HOME/.local/share/sidevoice\" --no-modify-path --yes";
// A file's lines: any part may be selected, as in any text.
const CONFIG = JSON.stringify({ mcpServers: { sidevoice: { command: "/Applications/Sidevoice.app/Contents/Resources/bin/sidevoice-connector", args: ["mcp", "--stdio"] } } }, null, 2);
// Taller than the box lets it be (16rem): the lines scroll, the button stays put.
const TALL = JSON.stringify({ mcpServers: {
  sidevoice: { command: "/Applications/Sidevoice.app/Contents/Resources/bin/sidevoice-connector", args: ["mcp", "--stdio"], env: { SIDEVOICE_LOG: "info" } },
  filesystem: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "/Users/me/projects"] },
  github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"], env: { GITHUB_TOKEN: "…" } },
} }, null, 2);

export const LongCommand: Story = { name: "Long command (wraps)", args: { text: LONG_COMMAND } };
export const MultiLine: Story = { name: "Several lines", args: { text: CONFIG } };

/** Every shape at once, the button at the top right of each: one line, one line wrapping, several lines, more lines than
 *  fit (scrolling), and several lines copied. */
export const Shapes: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ gap: 48 }}>
      <Snippet text="curl -fsSL https://sidevoice.ai/install.sh | sh" />
      <Snippet text={LONG_COMMAND} />
      <Snippet text={CONFIG} />
      <Snippet text={TALL} />
      <Snippet text={CONFIG} feedback="copied" />
    </div>
  ),
};
