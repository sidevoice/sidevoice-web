import { Button } from "../../components/ui/Button";
import { Tooltip } from "../../components/ui/Tooltip";
import { SidebarCollapseIcon, SidebarExpandIcon } from "../../components/ui/Icons";
import { translator } from "../../i18n/translator";
import { useVariant } from "../../lib/variants";
import { COMPACT_QUERY, NARROW_QUERY, RAIL_WITH_TRANSCRIPT_QUERY, useCallLayout, useMedia } from "../../state/call-layout";

/* VARIANTS (operator to pick, night shift 2026-11-29, sidevoice-web#645): where the control that collapses the
 * conversations' list into its rail, and expands it again, lives. E "logo": in the logo row, under the mark in the rail.
 * F "swap": as E, but in the rail it takes the logo's own slot, so nothing below shifts. G "big": a larger mark with the
 * wordmark under it, the control as E. H "title": at the stage header's far left, before the conversation's title, in
 * both states. A phone has no rail (its conversations drop from the header) and none of them. Once one is chosen, the
 * others and `useVariant` go. */
export const CONVERSATIONS_TOGGLE = ["logo", "swap", "big", "title"] as const;
export type ConversationsToggleVariant = (typeof CONVERSATIONS_TOGGLE)[number];
/** Where the control is drawn: the sidebar's brand row, or the stage's header. */
export type ConversationsTogglePlace = "brand" | "stage";
export const CONVERSATIONS_TOGGLE_NAME = "conversationsToggle";

export function useConversationsTogglePlace() {
  return useVariant<ConversationsToggleVariant>(CONVERSATIONS_TOGGLE_NAME, CONVERSATIONS_TOGGLE);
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
export function ConversationsToggle({ place }: { place: ConversationsTogglePlace }) {
  const t = translator();
  const variant = useConversationsTogglePlace();
  const { rail, toggle, narrow, compact, open } = useConversationsRail();
  // H in a compact window: the open list covers the stage, so the control rides in the list's own brand row meanwhile.
  const where: ConversationsTogglePlace = variant === "title" && !(compact && open) ? "stage" : "brand";
  if (narrow || where !== place) return null;
  const label = rail ? t("sidebar.expand") : t("sidebar.collapse");
  const icon = rail ? <SidebarExpandIcon size={20} /> : <SidebarCollapseIcon size={20} />;
  return (
    <Tooltip action content={label}>
      <Button variant="ghost" tone="neutral" size={place === "brand" && rail && variant !== "big" ? "icon" : "icon-sm"} data-conversations-toggle={variant}
        className={"conversations-toggle-" + variant}
        aria-controls="conversations" aria-expanded={!rail} aria-label={label} onClick={toggle}>
        {icon}
      </Button>
    </Tooltip>
  );
}
