import { useEffect, useRef, useState } from "react";
import { ContextMenu, ContextMenuItem, ContextMenuSeparator, DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, Heading, IconButton, Tooltip } from "@sidevoice/ui/primitives";
import { AgentLogo, EditIcon, MoreIcon, OtherMachineIcon, StateGlyph, ThisComputerIcon, UnlinkIcon } from "@sidevoice/ui/icons";
import { useRoomStore } from "../../state/room-store";
import { machineStatus } from "../settings/machine-status";
import { StateOnIcon, machineEntryName, machineEntryTitle } from "../settings/MachineState";
import type { ParticipantView } from "../../state/room-types";
import { translator } from "../../i18n/translator";
import { ConversationAvatar } from "../call/ConversationAvatar";
import { conversationState, hasUnread, isHolding, machineGroups, stateText } from "../call/conversation-state";
import { selectInCall, useStageConversation } from "../call/stage-view";
import { ConversationRename, type RenameEnd } from "./ConversationRename";
import { ConversationRows } from "./ConversationRows";
import { SwitchingSpinner } from "./SwitchingSpinner";
import "./room.css";

/** How a conversation's harness is reached, when that matters; the harness itself is its mark, never its name. */
function harnessLine(row: ParticipantView) {
  return [row.model, row.effort].filter(Boolean).join(" · ") + (row.route ? (row.model ? " · " : "") + row.route : "") || null;
}

/** The conversation menu, the one set of items for both its forms (the secondary click on a row and the row's ⋯): two sections
 *  split by a hairline, Rename on top and, below it, what takes the conversation off this device. That one is Unlink, not
 *  Delete: it deletes nothing. Other devices keep the conversation; once none shows it the room ends its voice link (texts
 *  not sent yet are not sent); it comes back for every device when its agent connects voice again. */
const MENUS = { context: { Item: ContextMenuItem, Separator: ContextMenuSeparator }, dropdown: { Item: DropdownMenuItem, Separator: DropdownMenuSeparator } } as const;
function ConversationMenuItems({ menu, onRename, onRemove }: { menu: keyof typeof MENUS; onRename(): void; onRemove(): void }) {
  const t = translator();
  const { Item, Separator } = MENUS[menu];
  return (
    <>
      <Item icon={<EditIcon />} onSelect={onRename}>{t("sidebar.rename")}</Item>
      <Separator />
      <Item danger icon={<UnlinkIcon />} onSelect={onRemove}>{t("sidebar.removeConversation")}</Item>
    </>
  );
}

/* The conversations, by machine: the room's list (its sidebar's body), each machine's name and state over its conversations' rows
 * — the creature's face with its state dot and unread mark, the title, the state line with the harness's mark —, the one on
 * the stage selected. On the room's store, wherever it is drawn: the room's sidebar, and the desktop floating card's list beside its
 * avatar (call-controls/CallCard.tsx, on the card's own store), which draws it without tooltips (none on the card: decided
 * 2026-12-03) and without the remove menus (the room's actions are not the card's), and only lets the call go to a conversation that
 * can take it (`disabled`). `rows`: the conversations to list, where the caller has them already (the card: the room's projection of
 * them relayed in its call, the one its ring counts); the room's store's otherwise. */
export function ConversationList({ rows, onSelect, disabled, rail = false, tooltips = true, manage = true, expand }: { rows?: ParticipantView[]; onSelect(threadId: string): void;
  disabled?(row: ParticipantView): boolean; rail?: boolean; tooltips?: boolean; manage?: boolean;
  /** Opens the list out of its rail: a name is edited where its title is, and the rail has no titles. */
  expand?(): void }) {
  // The conversation on the stage is the one marked in the list, whether or not the call has moved to it yet.
  const onStage = useStageConversation().threadId;
  const t = translator();
  const stored = useRoomStore((state) => state.participants);
  const participants = rows ?? stored;
  const machines = useRoomStore((state) => state.machines);
  const localStatus = useRoomStore((state) => state.facts.localHostStatus);
  const inCall = useRoomStore(selectInCall);
  const unread = (row: ParticipantView) => hasUnread(row, onStage);
  // The conversation whose name is being edited in place, and the one focus goes back to when that ends by the keyboard.
  const [renaming, setRenaming] = useState<string | null>(null);
  const refocus = useRef<string | null>(null);
  // Rename chosen from a menu: the field takes focus itself, so the menu giving focus back to where it opened must not.
  const fromMenu = useRef(false);
  const keepFocus = (event: Event) => { if (fromMenu.current) { fromMenu.current = false; event.preventDefault(); } };
  const rename = (row: ParticipantView) => { fromMenu.current = true; if (rail) expand?.(); setRenaming(row.threadId); };
  // Removed, its row takes the focus with it: it goes to the row after (or before), or to New conversation.
  const removed = useRef<{ thread: string; next: string | undefined } | null>(null);
  const remove = (row: ParticipantView) => {
    const threads = [...document.querySelectorAll<HTMLElement>(".participant-row")].map((node) => node.dataset.thread);
    const at = threads.indexOf(row.threadId);
    removed.current = { thread: row.threadId, next: threads[at + 1] ?? threads[at - 1] };
    void window.sidevoiceActions?.closeParticipant(row.threadId);
  };
  useEffect(() => {
    const was = removed.current;
    if (!was || participants.some((row) => row.threadId === was.thread)) return;
    removed.current = null;
    // A frame later: the menu it was removed from has let go of the focus by then.
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const row = [...document.querySelectorAll<HTMLElement>(".participant-row")].find((node) => node.dataset.thread === was.next);
      (row?.querySelector<HTMLElement>(".person") ?? document.querySelector<HTMLElement>("#conversations .new-conversation"))?.focus();
    });
  }, [participants]);
  const endRename = (end: RenameEnd) => { fromMenu.current = false; if (end === "key") refocus.current = renaming; setRenaming(null); };
  // The conversation went (closed, removed) while its name was being edited.
  useEffect(() => { if (renaming && !participants.some((row) => row.threadId === renaming)) setRenaming(null); }, [renaming, participants]);
  // Ended by the keyboard, focus goes back to the row, where the person was.
  useEffect(() => {
    if (renaming !== null || !refocus.current) return;
    const thread = refocus.current;
    refocus.current = null;
    [...document.querySelectorAll<HTMLElement>(".participant-row")].find((row) => row.dataset.thread === thread)?.querySelector<HTMLElement>(".person")?.focus();
  }, [renaming]);
  return (
    <>
  {machineGroups(participants).map((group) => {
        const machine = group.machine || t("sidebar.unknownMachine");
        // The machine's connected mark is the one Machines wears (StateOnIcon), from the same reach.
        const view = machines.find((entry) => entry.pairingId === group.rows[0]?.machineId) ?? null;
        const state = view ? machineStatus(view, localStatus, false, t) : null;
        return (
          <section className="sidebar-group" key={group.key} aria-label={state ? machineEntryName(machine, state, false, t) : machine}>
            {/* Its tooltip, beside it: the machine's state in words (its mark is only a dot), or in the rail, where its
              * name is folded away, the name. On hover: the section's name says it all to assistive tech. */}
            <Tooltip side="right" content={state ? machineEntryTitle(machine, state) : machine} enabled={tooltips && (!!state || rail)}>
              <Heading level={3} size="xs" className="sidebar-group-label" aria-hidden={rail || undefined}>
                <StateOnIcon icon={view?.local ? <ThisComputerIcon size={16} /> : <OtherMachineIcon size={16} />} status={state} /><span className="sidebar-group-name" translate="no">{machine}</span></Heading>
            </Tooltip>
            <ConversationRows
              className="sidebar-rows"
              rows={group.rows.map((row) => row.threadId === onStage && !row.selected ? { ...row, selected: true } : row)}
              onSelect={onSelect}
              disabled={disabled}
              // While the call moves, every row waits (disabled) in its own colours; the one it is moving to says so by a
              // spinner on its avatar's corner, where its dot is (shown after 150ms, so a quick switch flashes nothing).
              lead={(row) => <span className="sidebar-lead"><ConversationAvatar row={row} pop attention={unread(row)} />
                {row.switching && row.threadId === onStage && <SwitchingSpinner />}</span>}
              tooltip={tooltips ? (row) => [row.title + " · " + stateText(row, inCall, t), harnessLine(row), row.detail, row.activityNote].filter(Boolean).join("\n\n") : undefined}
              label={(row) => [row.title, stateText(row, inCall, t), unread(row) ? t("state.unread") : null].filter(Boolean).join(" · ")}
              sub={(row) => (
                <span className="sidebar-state" data-state={conversationState(row, inCall)}>
                  {row.harness && <AgentLogo logo={row.agent?.logo} size={12} />}
                  {isHolding(row) && <StateGlyph kind="holding" size={14} />}
                  <span className="sidebar-state-text">{stateText(row, inCall, t)}</span>
                </span>
              )}
              // The same options on the secondary click anywhere on the row (operator, 2026-10-16).
              wrap={manage ? (row, node) => <ContextMenu label={t("sidebar.options", { title: row.title })} onCloseAutoFocus={keepFocus}
                items={<ConversationMenuItems menu="context" onRename={() => rename(row)} onRemove={() => remove(row)} />}>{node}</ContextMenu> : undefined}
              aside={manage ? (row) => (
                // End-aligned under the ⋯ at the row's end, so the menu stays over the list.
                <DropdownMenu align="end" label={t("sidebar.options", { title: row.title })} onCloseAutoFocus={keepFocus}
                  trigger={<IconButton size="sm" className="participant-more" label={t("sidebar.options", { title: row.title })}><MoreIcon /></IconButton>}>
                  <ConversationMenuItems menu="dropdown" onRename={() => rename(row)} onRemove={() => remove(row)} />
                </DropdownMenu>
              ) : undefined}
              editing={manage ? renaming : null}
              edit={manage ? (row) => <ConversationRename title={row.title} onCancel={endRename}
                onSave={(title, end) => { endRename(end); void window.sidevoiceActions?.renameParticipant?.(row.threadId, title); }} /> : undefined}
            />
          </section>
        );
      })}
    </>
  );
}
