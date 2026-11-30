import { Button } from "../../components/ui/Button";
import { Tooltip } from "../../components/ui/Tooltip";
import { SidebarCollapseIcon, SidebarEdgeIcon, SidebarExpandIcon, SidevoiceMark } from "../../components/ui/Icons";
import { translator } from "../../i18n/translator";
import { useVariant } from "../../lib/variants";
import { COMPACT_QUERY, NARROW_QUERY, RAIL_WITH_TRANSCRIPT_QUERY, useCallLayout, useMedia } from "../../state/call-layout";

/* VARIANTS (operator to pick, sidevoice-web#645; F chosen 2026-11-30, now iterated): the control that collapses the
 * conversations' list into its rail, and expands it again. F "swap": open, a panel icon right of the logo row; collapsed,
 * it takes the logo's own slot, so nothing below shifts. F1 "mark": as F open; collapsed, the logo mark alone in that slot,
 * turning into the expand icon under the pointer or the keyboard's focus. F2 "edge": a round button on the sidebar's right
 * border, level with the logo row, its chevron turning with the state. A phone has no rail (its conversations drop from
 * the header) and none of them. Once one is chosen, the others and `useVariant` go. */
export const CONVERSATIONS_TOGGLE = ["swap", "mark", "edge"] as const;
export type ConversationsToggleVariant = (typeof CONVERSATIONS_TOGGLE)[number];
/** Where the control is drawn: the sidebar's brand row, or on the sidebar's border (just after it). */
export type ConversationsTogglePlace = "brand" | "edge";
export const CONVERSATIONS_TOGGLE_NAME = "conversationsToggle";

/* VARIANTS (operator to pick, 2026-11-30): how much of the brand the sidebar's head shows. "current": today's mark and
 * wordmark. "large": a larger mark, the wordmark at 20px semibold. "lockup": the mark on a soft tile, the wordmark larger,
 * more room around them. Collapsed, each keeps its mark at the rail's size. */
export const SIDEBAR_BRAND = ["current", "large", "lockup"] as const;
export type SidebarBrandVariant = (typeof SIDEBAR_BRAND)[number];
export const SIDEBAR_BRAND_NAME = "sidebarBrand";

export function useConversationsTogglePlace() {
  return useVariant<ConversationsToggleVariant>(CONVERSATIONS_TOGGLE_NAME, CONVERSATIONS_TOGGLE);
}

export function useSidebarBrand() {
  return useVariant<SidebarBrandVariant>(SIDEBAR_BRAND_NAME, SIDEBAR_BRAND);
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

/** The brand's mark as the sidebar's head wears it (its size and tile set by the sidebarBrand variant, in room.css). */
export function SidebarBrandMark() {
  return <span className="sidebar-brand-mark"><SidevoiceMark size={22} /></span>;
}

/** The toggle in the place `place`; nothing when the variant puts it elsewhere or the page is a phone's. */
export function ConversationsToggle({ place }: { place: ConversationsTogglePlace }) {
  const t = translator();
  const variant = useConversationsTogglePlace();
  const { rail, toggle, narrow } = useConversationsRail();
  const where: ConversationsTogglePlace = variant === "edge" ? "edge" : "brand";
  if (narrow || where !== place) return null;
  const label = rail ? t("sidebar.expand") : t("sidebar.collapse");
  const common = { "data-conversations-toggle": variant, "aria-controls": "conversations", "aria-expanded": !rail, "aria-label": label, onClick: toggle };
  if (place === "edge") {
    // F2: on the border, after the list in the page (the list clips what overflows it), so it follows the list's width.
    return (
      <div className="conversations-edge" data-rail={rail || undefined}>
        <Tooltip action content={label}>
          <button type="button" className="conversations-edge-button" {...common}><SidebarEdgeIcon /></button>
        </Tooltip>
      </div>
    );
  }
  // F1 in the rail: the mark, and under it the expand icon it turns into (room.css crossfades them).
  const face = variant === "mark" && rail
    ? <><span className="toggle-face" data-face="mark"><SidebarBrandMark /></span><span className="toggle-face" data-face="icon"><SidebarExpandIcon size={20} /></span></>
    : rail ? <SidebarExpandIcon size={20} /> : <SidebarCollapseIcon size={20} />;
  return (
    <Tooltip action content={label}>
      <Button variant="ghost" tone="neutral" size={rail ? "icon" : "icon-sm"} className={"conversations-toggle-" + variant} {...common}>
        {face}
      </Button>
    </Tooltip>
  );
}
