import { ContextMenu, ContextMenuItem, DropdownMenu, DropdownMenuItem, Heading, IconButton, Tooltip } from "@sidevoice/ui/primitives";
import { HarnessIcon, MoreIcon, OtherMachineIcon, StateGlyph, ThisComputerIcon, UnlinkIcon } from "@sidevoice/ui/icons";
import { useRoomStore } from "../../state/room-store";
import { machineStatus } from "../settings/machine-status";
import { StateOnIcon, machineEntryName, machineEntryTitle } from "../settings/MachineState";
import type { ParticipantView } from "../../state/room-types";
import { translator } from "../../i18n/translator";
import { ConversationAvatar } from "../call/ConversationAvatar";
import { conversationState, hasUnread, isHolding, machineGroups, stateText } from "../call/conversation-state";
import { selectInCall, useStageConversation } from "../call/stage-view";
import { ConversationRows } from "./ConversationRows";
import { SwitchingSpinner } from "./SwitchingSpinner";
import "./room.css";

/** How a conversation's harness is reached, when that matters; the harness itself is its mark, never its name. */
function harnessLine(row: ParticipantView) {
  return [row.model, row.effort].filter(Boolean).join(" · ") + (row.route ? (row.model ? " · " : "") + row.route : "") || null;
}

/* The conversations, by machine: the room's list (its sidebar's body), each machine's name and state over its conversations' row
 * cards — the creature's face with its state dot and unread mark, the title, the state line with the harness's mark —, the one on
 * the stage selected. On the room's store, wherever it is drawn: the room's sidebar, and the desktop floating card's list beside its
 * avatar (call-controls/CallCard.tsx, on the card's own store), which draws it without tooltips (none on the card: decided
 * 2026-12-03) and without the remove menus (the room's actions are not the card's), and only lets the call go to a conversation that
 * can take it (`disabled`). `rows`: the conversations to list, where the caller has them already (the card: the room's projection of
 * them relayed in its call, the one its ring counts); the room's store's otherwise. */
export function ConversationList({ rows, onSelect, disabled, rail = false, tooltips = true, manage = true }: { rows?: ParticipantView[]; onSelect(threadId: string): void;
  disabled?(row: ParticipantView): boolean; rail?: boolean; tooltips?: boolean; manage?: boolean }) {
  // The conversation on the stage is the one marked in the list, whether or not the call has moved to it yet.
  const onStage = useStageConversation().threadId;
  const t = translator();
  const stored = useRoomStore((state) => state.participants);
  const participants = rows ?? stored;
  const machines = useRoomStore((state) => state.machines);
  const localStatus = useRoomStore((state) => state.facts.localHostStatus);
  const inCall = useRoomStore(selectInCall);
  const unread = (row: ParticipantView) => hasUnread(row, onStage);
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
                  {row.harness && <HarnessIcon harness={row.harness} size={12} />}
                  {isHolding(row) && <StateGlyph kind="holding" size={14} />}
                  <span className="sidebar-state-text">{stateText(row, inCall, t)}</span>
                </span>
              )}
              // The same options on the secondary click anywhere on the row (operator, 2026-10-16): Remove from this device, for now.
              // Unlink, not Delete: it takes the conversation off this device and deletes nothing. Other devices keep it; once
              // none shows it the room ends its voice link (texts not sent yet are not sent); it comes back for every device
              // when its agent connects voice again.
              wrap={manage ? (row, node) => <ContextMenu label={t("sidebar.options", { title: row.title })}
                items={<ContextMenuItem danger icon={<UnlinkIcon />} onSelect={() => void window.sidevoiceActions?.closeParticipant(row.threadId)}>{t("sidebar.removeConversation")}</ContextMenuItem>}>{node}</ContextMenu> : undefined}
              aside={manage ? (row) => (
                // End-aligned under the ⋯ at the row's end, so the menu stays over the list.
                <DropdownMenu align="end" label={t("sidebar.options", { title: row.title })} trigger={<IconButton size="sm" className="participant-more" label={t("sidebar.options", { title: row.title })}><MoreIcon /></IconButton>}>
                  <DropdownMenuItem danger icon={<UnlinkIcon />} onSelect={() => void window.sidevoiceActions?.closeParticipant(row.threadId)}>{t("sidebar.removeConversation")}</DropdownMenuItem>
                </DropdownMenu>
              ) : undefined}
            />
          </section>
        );
      })}
    </>
  );
}
