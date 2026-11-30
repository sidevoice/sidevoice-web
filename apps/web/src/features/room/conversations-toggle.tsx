import { Button } from "../../components/ui/Button";
import { Tooltip } from "../../components/ui/Tooltip";
import { SidebarCollapseIcon, SidebarExpandIcon } from "../../components/ui/Icons";
import { translator } from "../../i18n/translator";
import { useVariant } from "../../lib/variants";
import { COMPACT_QUERY, NARROW_QUERY, RAIL_WITH_TRANSCRIPT_QUERY, useCallLayout, useMedia } from "../../state/call-layout";

/* VARIANTS (operator to pick, night shift 2026-11-29, sidevoice-web#642): where the control that collapses the
 * conversations' list into its rail, and expands it again, lives. It was in the list's header only, and the rail made
 * it a lone glyph that read as one more conversation. Each place shows it in both states; a phone has no rail (its
 * conversations drop from the header) and none of them. Once one is chosen, the others and `useVariant` go. */
export const CONVERSATIONS_TOGGLE = ["head", "edge", "stage", "foot", "logo"] as const;
export type ConversationsTogglePlace = (typeof CONVERSATIONS_TOGGLE)[number];
export const CONVERSATIONS_TOGGLE_NAME = "conversationsToggle";

export function useConversationsTogglePlace() {
  return useVariant<ConversationsTogglePlace>(CONVERSATIONS_TOGGLE_NAME, CONVERSATIONS_TOGGLE);
}

/** Whether the list is its rail, and what its toggle does: one owner for the sidebar and for every place of the control.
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

/** The toggle in the place `place`; nothing when the variant puts it elsewhere or the page is a phone's. */
export function ConversationsToggle({ place, count = 0 }: { place: ConversationsTogglePlace; count?: number }) {
  const t = translator();
  const chosen = useConversationsTogglePlace();
  const { rail, toggle, narrow, compact, open } = useConversationsRail();
  // C in a compact window: the open list covers the stage, so the control rides in the list's own header meanwhile.
  const where: ConversationsTogglePlace = chosen === "stage" && compact && open ? "head" : chosen;
  if (narrow || where !== place) return null;
  const label = rail ? t("sidebar.expand") : t("sidebar.collapse");
  const icon = rail ? <SidebarExpandIcon size={20} /> : <SidebarCollapseIcon size={20} />;
  const named = place === "foot" && !rail;
  return (
    <Tooltip action content={label}>
      <Button variant="ghost" tone="neutral" size={named ? "md" : place === "logo" && rail ? "icon" : "icon-sm"} block={named} data-conversations-toggle={place}
        className={place === "head" ? "sidebar-collapse" : "conversations-toggle-" + place}
        aria-controls="conversations" aria-expanded={!rail} aria-label={label} onClick={toggle}>
        {icon}{named && <span>{label}</span>}
        {/* In the rail the number of conversations rides on the control, as it did when the glyph was theirs. */}
        {rail && count > 0 && place !== "stage" && place !== "logo" && <span className="sidebar-count-badge" aria-hidden="true">{count}</span>}
      </Button>
    </Tooltip>
  );
}
