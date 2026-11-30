import { IconButton } from "../../components/ui/IconButton";
import { SidebarCollapseIcon, SidebarExpandIcon } from "../../components/ui/Icons";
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
 *  has no rail (its conversations drop from the header) and no such control. */
export function ConversationsToggle() {
  const t = translator();
  const { rail, toggle, narrow } = useConversationsRail();
  if (narrow) return null;
  const label = rail ? t("sidebar.expand") : t("sidebar.collapse");
  // An IconButton: its label is its name and its tooltip. Open it is the logo row's small control; in the rail it takes the
  // logo's slot at the rail's control size.
  return (
    <IconButton size={rail ? "md" : "sm"} className="sidebar-toggle" data-conversations-toggle=""
      aria-controls="conversations" aria-expanded={!rail} label={label} onClick={toggle}>
      {rail ? <SidebarExpandIcon size={20} /> : <SidebarCollapseIcon size={20} />}
    </IconButton>
  );
}
