import type { Meta, StoryObj } from "@storybook/react-vite";
import { Spinner } from "./Spinner";
import { Button } from "./Button";

/* Something is being waited for: a 16px ring in the current colour with a gap, turning on its own loop. It says nothing by
 * itself — the words beside it say the wait, and a status line says it as it starts (Text `announce`) — so it is hidden from
 * assistive technology unless it stands alone with a `label`. `inline` puts it in the line, beside those words; without it,
 * it is centred over the box it is in: a busy Button draws its own that way (Button `loading`). */
const meta = {
  title: "Primitives/Spinner",
  component: Spinner,
  args: { inline: true },
} satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

/** In a status line, beside the words that say the wait, in their colour. */
export const InALine: Story = {
  render: (args) => <div style={{ display: "grid", gap: 12 }}>
    <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}><Spinner {...args} />Starting…</p>
    <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, color: "var(--sv-text-muted)", fontSize: "var(--sv-font-sm)" }}><Spinner {...args} />Loading voices…</p>
  </div>,
};

/** Alone, with nothing beside it to say what it waits for: named. */
export const Alone: Story = { args: { label: "Loading" } };

/** Centred over its box: a busy Button's (shown once the wait has lasted 150ms). */
export const InAButton: Story = {
  render: () => <div style={{ display: "flex", gap: 12 }}>
    <Button variant="primary" loading>Save</Button>
    <Button variant="secondary" loading>Check again</Button>
  </div>,
};
