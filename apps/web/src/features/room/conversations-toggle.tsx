import { forwardRef } from "react";
import { Button, type ButtonProps } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { SidebarCollapseIcon, SidebarExpandIcon } from "../../components/ui/Icons";
import { Tooltip } from "../../components/ui/Tooltip";
import { translator } from "../../i18n/translator";
import { COMPACT_QUERY, NARROW_QUERY, RAIL_WITH_TRANSCRIPT_QUERY, useCallLayout, useMedia } from "../../state/call-layout";

/** Whether the list is its rail, and what its toggle does: one owner for the sidebar and for its control.
 *  One toggle. Opening the rail opens the sidebar; with the docked transcript in the way, the transcript makes room. A
 *  compact window opens and closes its list over the stage instead. */
export function useConversationsRail() {
  const collapsed = useCallLayout((state) => state.sidebarCollapsed);
  const open = useCallLayout((state) => state.conversationsOpen);
  const transcriptOpen = useCallLayout((state) => state.transcriptOpen);
  const toggleSidebar = useCallLayout((state) => state.toggleSidebar);
  const closeTranscript = useCallLayout((state) => state.closeTranscript);
  const openConversations = useCallLayout((state) => state.openConversations);
  const close = useCallLayout((state) => state.closeConversations);
  const narrow = useMedia(NARROW_QUERY);
  const compact = useMedia(COMPACT_QUERY);
  // A compact window's transcript opens over the call, never beside it: it squeezes nothing.
  const crowded = useMedia(RAIL_WITH_TRANSCRIPT_QUERY) && transcriptOpen && !narrow && !compact;
  const rail = compact ? !open : collapsed || crowded;
  const toggle = () => {
    if (compact) { if (open) close(); else openConversations(); return; }
    if (!rail) { toggleSidebar(); return; }
    if (collapsed) toggleSidebar();
    if (crowded) closeTranscript();
  };
  return { rail, toggle, narrow, compact, open, crowded };
}

/** The control that collapses the list into its rail and expands it again (operator, 2026-11-30, sidevoice-web#645):
 *  open, a panel icon at the logo row's end; collapsed, it takes the logo's own slot, so nothing below shifts. A phone
 *  has no rail (its conversations drop from the header) and no such control.
 *
 *  One IconButton, the same size open and in the rail (md: the rail's control size, #645), so it never changes size as
 *  the column folds: it rides the column's end edge from the logo row's end to the logo's slot (room.css), and its glyph
 *  crossfades between the two panel drawings, which differ only in the chevron, so the chevron is seen to turn round. Its
 *  label is its name and its tooltip. */
export function ConversationsToggle() {
  const t = translator();
  const { rail, toggle, narrow } = useConversationsRail();
  if (narrow) return null;
  const label = rail ? t("sidebar.expand") : t("sidebar.collapse");
  return (
    <IconButton size="md" className="sidebar-toggle" data-conversations-toggle=""
      aria-controls="conversations" aria-expanded={!rail} label={label} onClick={toggle}>
      <span className="sidebar-toggle-glyphs" aria-hidden="true">
        <SidebarCollapseIcon className="sidebar-glyph-collapse" />
        <SidebarExpandIcon className="sidebar-glyph-expand" />
      </span>
    </IconButton>
  );
}

export type RailButtonProps = ButtonProps & {
  /** The list is its rail: the visible words have gone, so they become the tooltip. */
  rail: boolean;
  /** What the tooltip says in the rail: the button's name. */
  tip: string;
};

/** A button of the conversations' column that keeps its shape in the rail (New conversation, Settings): its icon stays on
 *  the avatars' column and only its words go (they fade, room.css), so nothing is swapped mid-fold for another button.
 *  With the words gone, its name is its tooltip there, as an IconButton's is; open, the words say it and no tooltip
 *  repeats them. Its props and ref are the Button's, so it can be another component's trigger (a Popover's). */
export const RailButton = forwardRef<HTMLButtonElement, RailButtonProps>(function RailButton({ rail, tip, ...props }, ref) {
  return <Tooltip action content={tip} enabled={rail}><Button ref={ref} {...props} /></Tooltip>;
});
