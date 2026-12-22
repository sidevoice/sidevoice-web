import type { Meta, StoryObj } from "@storybook/react-vite";
import { MachinesIcon, TranscriptionIcon, VoicesIcon } from "../icons/Icons";
import { Button } from "./Button";
import { DescriptionItem, DescriptionList } from "./DescriptionList";

/* Terms and their values, read as a list of so many items. "columns" (default): each term beside its value, the terms' column
 * as wide as its longest, in the small size — a sheet of facts. "stacked": each term over its value as a small muted heading —
 * a recap whose values are long. "details": rows of what something runs on, each an icon in a neutral tile, a small name
 * over its value, and its state at the end. "line": one thing's facts on a line, a dot between them, the terms read
 * but not drawn. A long value wraps rather than overflow. `translate="no"` on a value that is a name or a
 * code. */
const meta = {
  title: "Primitives/DescriptionList",
  component: DescriptionList,
  args: { layout: "columns" },
  argTypes: { layout: { control: "inline-radio", options: ["columns", "stacked", "details", "line"] } },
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

/** What a call runs on: two lists, parted by a hairline; a row that needs something says so and offers it. */
export const Details: Story = {
  args: { layout: "details" },
  render: (args) => <div style={{ maxWidth: 340 }}>
    <DescriptionList {...args}>
      <DescriptionItem icon={<MachinesIcon />} term="Machine" translate="no" state={{ status: "connected", label: "Online" }}>Laptop</DescriptionItem>
    </DescriptionList>
    <DescriptionList {...args}>
      <DescriptionItem icon={<TranscriptionIcon />} term="Speech to text · on this device" translate="no" state={{ status: "connected", label: "ready" }}>whisper-base</DescriptionItem>
      <DescriptionItem icon={<VoicesIcon />} term="Text to speech · through ElevenLabs" translate="no" state={{ status: "attention", label: "needs a key" }}
        extra={<Button variant="tonal" size="sm">Add the key</Button>}>eleven_flash_v2_5</DescriptionItem>
    </DescriptionList>
  </div>,
};

/** A model's facts on one line. Narrow, it wraps, with no dot at the start or the end of a line. */
export const Line: Story = {
  args: { layout: "line" },
  render: (args) => <div style={{ maxWidth: 420 }}><DescriptionList {...args}>
    <DescriptionItem term="Languages">English, Spanish</DescriptionItem>
    <DescriptionItem term="Runs on">CPU</DescriptionItem>
    <DescriptionItem term="Size">148 MB on this device</DescriptionItem>
  </DescriptionList></div>,
};

/** Rows that need no word: done (a check), or not there yet (a neutral dash, the value saying why). */
export const Marks: Story = {
  render: () => <div style={{ maxWidth: 420 }}><DescriptionList layout="details">
    <DescriptionItem icon={<VoicesIcon size={18} />} term="Voice" mark={{ kind: "done" }}>kokoro-82m-v1.0</DescriptionItem>
    <DescriptionItem icon={<TranscriptionIcon size={18} />} term="Transcription" mark={{ kind: "missing" }}>Not downloaded yet</DescriptionItem>
  </DescriptionList></div>,
};
