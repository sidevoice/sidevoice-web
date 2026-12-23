import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { NewConversation, NewConversationPanel } from "./NewConversation";
import { OverlayPortalProvider, PopoverSurface } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import "./new-conversation.css";

/* A new conversation, from the foot of the conversations: the sidebar's button, its "+" on the avatars' column and its
 * words after it; in the rail the same button, narrowed by the column to its "+" (its words and frame gone, its name its
 * tooltip: ConversationSidebar › Rail; T9). A phone's header has another trigger, a dashed circle in the avatars' row,
 * styled only at a phone's width: not shown. The page cannot
 * start one yet, so its panel says where to say what (its heading line), the phrase to copy and, quietly, that it cannot: wider
 * than a popover (30rem) so the phrase has room. It closes by the × at its top corner, as well as by Escape or a press outside,
 * and gives the focus back to what opened it. "Panel" draws it as its popover does (`.ui-popover.connect-popover`) but in the
 * page, so it shows open in both themes: an open popover closes when another takes the focus. "Triggers" are the real ones:
 * press one to open the real panel beside it. */

/** Overlays opened inside drawn in this box, so they wear its theme (each theme's column is its own). */
function Overlays({ children }: { children: ReactNode }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return <div ref={setBox}><OverlayPortalProvider container={box}>{children}</OverlayPortalProvider></div>;
}

const meta = {
  title: "Product/Room/NewConversation",
  parameters: { catalogue: { width: 500 } },
  component: NewConversation,
  args: { rail: false, header: false },
  argTypes: { header: { control: false, description: "A phone's header trigger: styled only at a phone's width." } },
} satisfies Meta<typeof NewConversation>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The panel, open: the popover's frame (raised surface, its border and shadow, 30rem) around what to tell the agent, the
 *  × at its top corner (here it closes nothing: the panel is drawn in the page). */
export const Panel: Story = {
  render: () => <PopoverSurface label={translator()("sidebar.new")} title={translator()("connect.body")} className="connect-popover"><NewConversationPanel onClose={() => {}} /></PopoverSurface>,
};

/** The sidebar's button (secondary, the column's width): it opens the panel above it (in the rail, to the right of its
 *  "+": ConversationSidebar › Rail). */
export const Triggers: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Overlays>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 48, minHeight: 560, padding: 24 }}>
        <div style={{ width: 240 }}><p className="catalogue-label">Sidebar</p><NewConversation /></div>
      </div>
    </Overlays>
  ),
};
