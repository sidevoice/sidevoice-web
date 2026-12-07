import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Scrim } from "./Scrim";
import { Button } from "./Button";

/* The dimmed page behind a sheet that slides over it (the transcript over the call on a phone, the conversations' column over
 * the room): a press on it closes the sheet. The pointer's way only — hidden from assistive technology, never focused; the
 * sheet's own close is the keyboard's. It fades in and out on the base time. It covers the window; here it is held inside the
 * story's frame (its `position` is the story's) so the catalogue's light and dark copies keep their own. */
const meta = {
  title: "Primitives/Scrim",
  component: Scrim,
  args: { open: true, onDismiss: () => {} },
} satisfies Meta<typeof Scrim>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open the sheet; press the dimmed page to close it. */
export const OverAPage: Story = {
  render: function Render() {
    const [open, setOpen] = useState(false);
    return <div style={{ position: "relative", height: 240, overflow: "hidden", borderRadius: 12, boxShadow: "0 0 0 1px var(--sv-hairline)", contain: "paint" }}>
      <div style={{ padding: 16 }}><Button variant="secondary" onClick={() => setOpen(true)}>Open the sheet</Button></div>
      <Scrim open={open} onDismiss={() => setOpen(false)} style={{ position: "absolute" }} />
      <div style={{ position: "absolute", insetInline: 0, bottom: 0, height: 120, padding: 16, borderRadius: "16px 16px 0 0", background: "var(--sv-surface)",
        translate: open ? "0 0" : "0 105%", transition: "translate var(--sv-dur-base) var(--sv-ease)" }}>
        <Button variant="ghost" tone="neutral" onClick={() => setOpen(false)}>Close</Button>
      </div>
    </div>;
  },
};
