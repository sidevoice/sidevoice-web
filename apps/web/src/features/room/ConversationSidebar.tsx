import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { Badge, type BadgeAppearance, type BadgeTone, ContextMenu, ContextMenuItem, DropdownMenu, DropdownMenuItem, IconButton, Tooltip } from "@sidevoice/ui/primitives";
import { CloseUpIcon, ConversationsIcon, HarnessIcon, MoreIcon, OtherMachineIcon, SettingsIcon, SidevoiceMark, StateGlyph, ThisComputerIcon, UnlinkIcon } from "@sidevoice/ui/icons";
import { useSurface } from "../../lib/use-surface";
import { useSheetDrag } from "../../lib/use-sheet-drag";
import { isNarrow, useCallLayout } from "../../state/call-layout";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import { GearNewMark, useHighlights } from "../highlights/highlights";
import { useSettingsAttention } from "../settings/settings-attention";
import { useUpdateMark } from "../updates/update-mark";
import { machineStatus } from "../settings/machine-status";
import { StateOnIcon, machineEntryName, machineEntryTitle } from "../settings/MachineState";
import type { ParticipantView } from "../../state/room-types";
import { translator } from "../../i18n/translator";
import { ConversationAvatar } from "../call/ConversationAvatar";
import { conversationState, hasUnread, isHolding, machineGroups, stateText } from "../call/conversation-state";
import { selectInCall, useStageConversation } from "../call/stage-view";
import { ConversationRows } from "./ConversationRows";
import { ConversationsToggle, RailButton, useConversationsRail } from "./conversations-toggle";
import { NewConversation } from "./NewConversation";
import { openSettings } from "../settings/open-settings";
import "./room.css";

/** How a conversation's harness is reached, when that matters; the harness itself is its mark, never its name. */
function harnessLine(row: ParticipantView) {
  return [row.model, row.effort].filter(Boolean).join(" · ") + (row.route ? (row.model ? " · " : "") + row.route : "") || null;
}

/** Asked for by the runtime when a call finds no conversation to land on. */
export const OPEN_CONVERSATIONS = "sidevoice-conversations-open";

/** The rail's count badge on the heading's icon (T41): a solid neutral count until the human decides (the catalogue's
 *  Product/Room/ConversationSidebar › Rail count options shows the three). Accent is the gear's "new" count's colour, so
 *  beside it a total would read as new; soft is the quietest. The catalogue's options only. */
export type RailCountLook = "neutral" | "accent" | "soft";
const COUNT_LOOK: Record<RailCountLook, { tone: BadgeTone; appearance: BadgeAppearance }> = {
  neutral: { tone: "neutral", appearance: "solid" }, accent: { tone: "accent", appearance: "solid" }, soft: { tone: "neutral", appearance: "soft" },
};
/** Past this the rail's badge says "99+" (the heading's words, and its name, say the whole count). */
const RAIL_COUNT_MAX = 99;

/* What is talking in this room, grouped by the machine each conversation runs on, each with its agent's avatar and
 * the dot of its state. On a desktop it is a column that collapses into a rail of the same avatars, and stays as it
 * was left; with the transcript docked and no room for both, it is the rail, and opening it puts the transcript away.
 * On a phone (2026-10-10) there is no room for it beside the call: the header carries a few avatars, and this same
 * list drops from it as a dialog over the dimmed call — choosing a conversation, the chevron, a tap outside or Escape
 * puts it away, and focus goes back to what opened it, or, a conversation chosen, to its avatar in the header.
 * A compact desktop window (560–899px, a fine pointer: COMPACT_QUERY, 2026-10-15) has room for the rail alone: its
 * toggle opens the whole list over the dimmed stage, from the rail's own place, without moving the call or touching the
 * saved choice — a dialog as the phone's is, put away the same ways, focus back to the toggle or to the one chosen. */
/** `blocked`: nothing set up to talk to yet (the setup put off, or no machine): no conversations and no New
 *  conversation, only the brand and Settings (operator, 2026-10-16). `countLook`: the rail's count badge (RailCountLook). */
export function ConversationSidebar({ blocked = false, countLook = "neutral" }: { blocked?: boolean; countLook?: RailCountLook } = {}) {
  // The conversation on the stage is the one marked in the list, whether or not the call has moved to it yet.
  const onStage = useStageConversation().threadId;
  const t = translator();
  const participants = useRoomStore((state) => state.participants);
  const machines = useRoomStore((state) => state.machines);
  const localStatus = useRoomStore((state) => state.facts.localHostStatus);
  const inCall = useRoomStore(selectInCall);
  const openConversations = useCallLayout((state) => state.openConversations);
  const close = useCallLayout((state) => state.closeConversations);
  const { rail, narrow, compact, open } = useConversationsRail();
  const modal = (narrow || compact) && open;
  const panel = useRef<HTMLElement>(null);

  // The list over the call belongs to the layout it opened in: the window turned into another one, it is put away.
  const layout = narrow ? "phone" : compact ? "compact" : "desktop";
  const laidOut = useRef(layout);
  useEffect(() => {
    if (laidOut.current === layout) return;
    laidOut.current = layout;
    close();
  }, [layout, close]);
  useEffect(() => {
    // On a desktop the list is always on screen; only a phone has to bring it down.
    const show = () => { if (isNarrow()) openConversations(); };
    window.addEventListener(OPEN_CONVERSATIONS, show);
    return () => window.removeEventListener(OPEN_CONVERSATIONS, show);
  }, [openConversations]);
  // The panel hangs from the header's lower edge, wherever it is: measured once per opening, before it paints.
  useLayoutEffect(() => {
    if (!modal || !narrow) return;
    const header = document.querySelector(".room-header");
    if (header) panel.current?.style.setProperty("--conversations-top", header.getBoundingClientRect().bottom + "px");
  }, [modal, narrow]);
  // Chosen on a phone, a conversation is in the header's row (its last slot if need be): focus goes to its avatar there,
  // not back to the chevron; on a compact desktop, to its avatar in the rail.
  const chosen = useRef<string | null>(null);
  // A phone's list goes back up into the header when pushed up, by its title row or by the list scrolled to its end.
  const scrim = useRef<HTMLDivElement>(null);
  useSheetDrag({ enabled: narrow && modal, sheet: panel, edge: "top", handle: ".sidebar-head", scroller: ".sidebar-body", scrim, onDismiss: close });
  useSurface({
    open: modal, close, container: panel, modal,
    initialFocus: () => panel.current?.querySelector<HTMLElement>(".participant-row[data-selected] .person:not(:disabled)")
      ?? panel.current?.querySelector<HTMLElement>(".person:not(:disabled)") ?? panel.current?.querySelector<HTMLElement>(".sidebar-close"),
    fallbackFocus: () => narrow
      ? document.querySelector<HTMLElement>("button.conversations-toggle") ?? document.querySelector<HTMLElement>(".room-header .header-new")
      : document.querySelector<HTMLElement>("[data-conversations-toggle]"),
    returnFocus: () => {
      const threadId = chosen.current;
      chosen.current = null;
      if (!threadId) return null;
      if (!narrow) return [...panel.current?.querySelectorAll<HTMLElement>(".participant-row") ?? []].find((row) => row.dataset.thread === threadId)?.querySelector<HTMLElement>(".person");
      return [...document.querySelectorAll<HTMLElement>(".room-header .header-avatar")].find((avatar) => avatar.dataset.thread === threadId);
    },
  });

  const select = (threadId: string) => {
    window.sidevoiceActions?.selectParticipant(threadId);
    if (modal) chosen.current = threadId;
    close();
  };
  const unread = (row: ParticipantView) => hasUnread(row, onStage);

  return (
    <>
      <aside id="conversations" ref={panel} className="conversation-sidebar" data-collapsed={rail || undefined} data-open={open || undefined}
        role={modal ? "dialog" : undefined} aria-modal={modal || undefined} aria-label={t("sidebar.title")}>
        {/* The brand at the column's head, where the room has no header (VARIANTS layout "meet"); hidden otherwise. */}
        <div className="sidebar-brand"><span className="sidebar-brand-mark"><SidevoiceMark size={28} /></span><span className="sidebar-brand-name" translate="no">Sidevoice</span>
          {/* The control rides in the logo row, at its end when open, in the logo's slot in the rail. */}
          <ConversationsToggle />
        </div>
        <div className="sidebar-head">
          {/* The list's heading: its icon on the avatars' column, its title, and how many there are as part of the title (T9:
              no chip of its own). In the rail the words and the count fade (still the heading's name: "Conversations 5") and
              the count comes back as a badge on the icon's corner, as a notification count (T41, room.css); none at 0. A
              phone has no rail, so no badge. */}
          <h2 className="sidebar-heading"><ConversationsIcon size={16} /><span className="sidebar-title"><span className="sidebar-title-text">{t("sidebar.title")}</span></span>
            {/* A space for assistive tech ("Conversations 5"); a flex row draws none. */}
            {!blocked && <>{" "}<span className="conversations-count">{participants.length}</span></>}
            {!blocked && !narrow && participants.length > 0 && <Badge {...COUNT_LOOK[countLook]} size="xs" count={participants.length} max={RAIL_COUNT_MAX} ring
              className="conversations-badge" aria-hidden="true" />}</h2>
          <IconButton size="sm" className="sidebar-close" label={t("sidebar.close")} onClick={close}>
            <CloseUpIcon />
          </IconButton>
        </div>
        <div id="participants" className="sidebar-body">
          {!blocked && machineGroups(participants).map((group) => {
            const machine = group.machine || t("sidebar.unknownMachine");
            // The machine's connected mark is the one Machines wears (StateOnIcon), from the same reach.
            const view = machines.find((entry) => entry.pairingId === group.rows[0]?.machineId) ?? null;
            const state = view ? machineStatus(view, localStatus, false, t) : null;
            return (
              <section className="sidebar-group" key={group.key} aria-label={state ? machineEntryName(machine, state, false, t) : machine}>
                {/* Its tooltip, beside it: the machine's state in words (its mark is only a dot), or in the rail, where its
                  * name is folded away, the name. On hover: the section's name says it all to assistive tech. */}
                <Tooltip side="right" content={state ? machineEntryTitle(machine, state) : machine} enabled={!!state || rail}>
                  <h3 className="sidebar-group-label" aria-hidden={rail || undefined}>
                    <StateOnIcon icon={view?.local ? <ThisComputerIcon size={16} /> : <OtherMachineIcon size={16} />} status={state} /><span className="sidebar-group-name" translate="no">{machine}</span></h3>
                </Tooltip>
                <ConversationRows
                  className="sidebar-rows"
                  rows={group.rows.map((row) => row.threadId === onStage && !row.selected ? { ...row, selected: true } : row)}
                  onSelect={select}
                  // While the call moves, every row waits (disabled) in its own colours; the one it is moving to says so by a
                  // spinner on its avatar's corner, where its dot is (shown after 150ms, so a quick switch flashes nothing).
                  lead={(row) => <span className="sidebar-lead"><ConversationAvatar row={row} pop attention={unread(row)} />
                    {row.switching && row.threadId === onStage && <span className="ui-spinner sidebar-switching" aria-hidden="true" />}</span>}
                  tooltip={(row) => [row.title + " · " + stateText(row, inCall, t), harnessLine(row), row.detail, row.activityNote].filter(Boolean).join("\n\n")}
                  label={(row) => [row.title, stateText(row, inCall, t), unread(row) ? t("state.unread") : null].filter(Boolean).join(" · ")}
                  sub={(row) => (
                    <span className="sidebar-state" data-state={conversationState(row, inCall)}>
                      {row.harness && <HarnessIcon harness={row.harness} size={12} />}
                      {isHolding(row) && <StateGlyph kind="holding" size={14} />}
                      <span className="sidebar-state-text">{stateText(row, inCall, t)}</span>
                    </span>
                  )}
                  // The same options on the secondary click anywhere on the row (operator, 2026-10-16): Remove from this device, for now.
                  // Unlink, not Delete: it takes the conversation off this device and deletes nothing. Other devices keep it; once
                  // none shows it the room ends its voice link (texts not sent yet are not sent); it comes back for every device
                  // when its agent connects voice again.
                  wrap={(row, node) => <ContextMenu label={t("sidebar.options", { title: row.title })}
                    items={<ContextMenuItem danger icon={<UnlinkIcon />} onSelect={() => void window.sidevoiceActions?.closeParticipant(row.threadId)}>{t("sidebar.removeConversation")}</ContextMenuItem>}>{node}</ContextMenu>}
                  aside={(row) => (
                    // End-aligned under the ⋯ at the row's end, so the menu stays over the list.
                    <DropdownMenu align="end" label={t("sidebar.options", { title: row.title })} trigger={<IconButton size="sm" className="participant-more" label={t("sidebar.options", { title: row.title })}><MoreIcon /></IconButton>}>
                      <DropdownMenuItem danger icon={<UnlinkIcon />} onSelect={() => void window.sidevoiceActions?.closeParticipant(row.threadId)}>{t("sidebar.removeConversation")}</DropdownMenuItem>
                    </DropdownMenu>
                  )}
                />
              </section>
            );
          })}
          {!blocked && !participants.length && <p className="sidebar-empty">{t("sidebar.empty")}</p>}
          {/* A new conversation follows the last one, in either layout. */}
          {!blocked && <div className="sidebar-new"><NewConversation rail={rail && !narrow} /></div>}
        </div>
        {/* Settings holds a desktop's foot (a phone has its gear in the header); what joins it later (notifications…)
            opens upward from here. A phone has no updates entry: its page picks up a new version when next opened. */}
        {!narrow && <div className="sidebar-foot">
          <SidebarSettings rail={rail} onOpen={close} />
        </div>}
      </aside>
      <div ref={scrim} className="conversations-scrim" data-open={open || undefined} aria-hidden="true" onClick={close} />
    </>
  );
}

/** Settings at the conversations' foot: its gear on the avatars' column and its name after it; in the rail the name goes
 *  (the same button, narrowed), and its label is its tooltip there; its mark when something is new. */
function SidebarSettings({ rail, onOpen }: { rail: boolean; onOpen: () => void }) {
  const t = translator();
  const store = useContext(RoomStoreContext);
  const news = useHighlights();
  const attention = useSettingsAttention();
  const update = useUpdateMark();
  const label = attention ? t("settings.attention") : news.length ? t("highlights.gear", { n: news.length }) : update ? t("settings.updateAvailable") : t("header.settings");
  return (
    // Settings' own trigger (aria-controls): closed, Settings gives focus back here when what opened it has gone.
    <RailButton rail={rail} tip={label} variant="ghost" tone="neutral" block className="sidebar-settings" aria-label={label}
      aria-haspopup="dialog" aria-controls="language-settings"
      onClick={() => { onOpen(); openSettings({}, store); }}>
      <SettingsIcon /><span className="sidebar-label">{t("header.settings")}</span><GearNewMark count={news.length} attention={attention} update={update} />
    </RailButton>
  );
}
