import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { VisuallyHidden } from "./VisuallyHidden";
import { Button } from "./Button";

/* Words for assistive technology only: in the page and read, never seen — a control's fuller name, what a mark means, a live
 * region that says what changed (`announce`). It takes no room: nothing seen moves. The stories outline where it is, so the
 * catalogue shows something; a screen reader (or the accessibility panel) reads it. */
const meta = {
  title: "Primitives/VisuallyHidden",
  component: VisuallyHidden,
  args: { children: " (opens in a new tab)" },
} satisfies Meta<typeof VisuallyHidden>;
export default meta;
type Story = StoryObj<typeof meta>;

/** After seen words: the button reads "3 unread replies"; the eye sees "3". */
export const FullerName: Story = {
  render: () => <Button variant="secondary">3<VisuallyHidden> unread replies</VisuallyHidden></Button>,
};

/** A polite live region: pressing the button says "Machine forgotten" without moving focus or drawing anything. */
export const LiveRegion: Story = {
  render: function Render() {
    const [said, setSaid] = useState("");
    return <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <Button variant="secondary" onClick={() => setSaid(said ? "" : "Machine forgotten")}>Forget the machine</Button>
      <VisuallyHidden announce="polite">{said}</VisuallyHidden>
      <span className="catalogue-label" style={{ margin: 0 }}>status: “{said}”</span>
    </div>;
  },
};
