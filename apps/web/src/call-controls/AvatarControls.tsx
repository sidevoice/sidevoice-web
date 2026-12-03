/* The avatar format's controls drawn near the creature (an open decision, lib/card-avatar.ts: arc, pill, rails, orbit), in place of
 * today's compact card under it. Every option has the same controls, the module's IconButtons in the dock's order — the
 * conversations (switch), the microphone, captions, skip, hang up, ⋯ — and only lays them out and brings them out differently
 * (call-card.css "The avatar's controls near the creature"). They are in the page while folded (Tab reaches them, which opens the
 * card), shown with the card's `data-expanded`; what they open (the conversations, devices, ⋯) is the card's panel under the
 * creature (CallCard.tsx PanelCard). No tooltips on the card (operator, 2026-12-03, decided: over the creature they cover the
 * neighbouring buttons and stay behind as the pointer moves on): each control's name is its accessible name alone, in the card's
 * own words (card.*, toolbar.*, header.menu). What the card does by itself (captions, a panel) waits out the click guard as the
 * commands do (card-shell.tsx `guarded`). */
import type { CSSProperties, ReactNode } from "react";
import { CaptionsIcon, CaptionsOffIcon, ConversationsIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, MoreIcon, SkipIcon } from "@sidevoice/ui/icons";
import { Badge, Button, Card, IconButton, IconSwap, StatusDot, type IconButtonSize } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import { ConversationAvatar } from "../features/call/ConversationAvatar";
import { setCaptions, useCaptions } from "../state/captions";
import type { CardSize } from "../state/floating-card";
import type { CardAvatar } from "../lib/card-avatar";
import type { ParticipantView } from "../state/room-types";
import { PANEL_TOGGLE, type CardShell } from "./card-shell";
import type { CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

type Look = Exclude<CardAvatar, "current">;
type Control = "conversations" | "mute" | "captions" | "skip" | "hangup" | "more";

/** The buttons' size at each of the card's sizes: 24px on the smallest creature (the project's least target), 32px, 40px. */
const BUTTON: Record<CardSize, IconButtonSize> = { s: "xs", m: "sm", l: "md" };

/** Where each control sits, by option: the arc's and the orbit's angles (degrees, 0 at the creature's right, 90 under it), the
 *  rails' side and row. The dock's order, the conversations first. */
const ARC: Record<Control, number> = { conversations: 180, mute: 144, captions: 108, skip: 72, hangup: 36, more: 0 };
/** The orbit's lower arc: the call's controls 40° apart, from its left to its right, leaving the ring open at its sides. */
const ORBIT_LOW: Record<Exclude<Control, "conversations">, number> = { mute: 170, captions: 130, skip: 90, hangup: 50, more: 10 };
const RAILS: Record<Control, ["start" | "end", number]> = {
  conversations: ["start", 0], captions: ["start", 1], mute: ["start", 2],
  more: ["end", 0], skip: ["end", 1], hangup: ["end", 2],
};
/** The orbit's upper arc: the call's conversation at the top and one either side (40° apart), an open arc whatever their number;
 *  the next ones wait just past its ends, unseen, so that switching turns the ring rather than swapping faces. */
const ORBIT_SIDE = 1;
const ORBIT_STEP = 40;

export function AvatarControls({ look, size, state, shell, t }: { look: Look; size: CardSize; state: CallControlsState; shell: CardShell; t: Translate }) {
  const call = state.call;
  const captions = useCaptions();
  const muted = !call.micEnabled;
  const button = BUTTON[size];
  // Over the creature each button is a raised circle of its own; on the pill's raised tray they lie flat, as the dock's do.
  const raised = look === "pill" ? "ghost" : "secondary";
  const { panel, setPanel, run, guarded } = shell;
  const count = call.participants.length;
  const unread = call.participants.filter((row) => hasUnread(row, null)).length;
  const conversationsName = unread ? t("card.conversationsCountUnread", { n: count, unread }) : t("card.conversationsCount", { n: count });
  const muteLabel = muted ? t("card.unmute") : t("card.mute");
  const captionsLabel = t(captions ? "toolbar.captionsHide" : "toolbar.captionsShow");
  const moreOpen = panel === "more" || panel === "devices";

  const controls: Record<Control, ReactNode> = {
    conversations: (
      <IconButton key="conversations" label={conversationsName} tooltip={false} size={button} shape="circle" variant={panel === "conversations" ? "tonal" : raised}
        className={PANEL_TOGGLE} aria-expanded={panel === "conversations"} aria-haspopup="dialog"
        onClick={() => guarded(() => setPanel(panel === "conversations" ? null : "conversations"))}>
        <ConversationsIcon />
        {unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
      </IconButton>
    ),
    mute: (
      <IconButton key="mute" label={muteLabel} tooltip={false} size={button} shape="circle" variant={raised} tone={muted ? "danger" : "neutral"} aria-pressed={muted}
        aria-description={state.muteShortcut ? t("card.shortcut", { action: muteLabel, shortcut: state.muteShortcut }) : undefined} disabled={call.micDisabled} onClick={() => run({ command: "toggle-mute" })}>
        <IconSwap show={muted ? "off" : "on"} faces={{ on: <MicrophoneIcon />, off: <MicrophoneOffIcon /> }} />
        {/* A microphone that gives no sound though it is not muted: the dock's mark, its amber dot on the rim (the room's notices
            say the rest; the card has none). */}
        {call.micSilent && !muted && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
      </IconButton>
    ),
    captions: (
      <IconButton key="captions" label={captionsLabel} tooltip={false} size={button} shape="circle" variant={captions ? "tonal" : raised} aria-pressed={captions}
        onClick={() => guarded(() => setCaptions(!captions))}>
        <IconSwap show={captions ? "on" : "off"} faces={{ on: <CaptionsIcon />, off: <CaptionsOffIcon /> }} />
      </IconButton>
    ),
    skip: (
      <IconButton key="skip" label={t("card.skip")} tooltip={false} size={button} shape="circle" variant={raised} disabled={!call.canSkip} onClick={() => run({ command: "skip-reply" })}>
        <SkipIcon />
      </IconButton>
    ),
    hangup: (
      <IconButton key="hangup" label={t("card.hangUp")} tooltip={false} size={button} shape="circle" variant="danger" onClick={() => run({ command: "hang-up" })}>
        <HangupIcon />
      </IconButton>
    ),
    more: (
      <IconButton key="more" label={t("header.menu")} tooltip={false} size={button} shape="circle" variant={moreOpen ? "tonal" : raised}
        className={PANEL_TOGGLE} aria-expanded={moreOpen} onClick={() => guarded(() => setPanel(moreOpen ? null : "more"))}>
        <MoreIcon />
      </IconButton>
    ),
  };

  /** A control in its place: the custom properties its option's rules read (an angle, a side and row, a delay out). */
  const at = (control: Control, style: Record<string, string | number>) => (
    <span key={control} className="avatar-control" data-control={control} style={style as CSSProperties}>{controls[control]}</span>
  );
  // Out from the middle: the controls nearest the creature's middle come first, 30ms apart.
  const delay = (index: number, of: number) => `${Math.round(Math.abs(index - (of - 1) / 2) * 30)}ms`;
  const order = Object.keys(ARC) as Control[];
  const low = Object.keys(ORBIT_LOW) as Array<keyof typeof ORBIT_LOW>;

  return (
    <div className="avatar-controls" data-look={look} role="group" aria-label={t("card.controls")}>
      {look === "arc" && order.map((control, index) => at(control, { "--a": ARC[control] + "deg", "--d": delay(index, order.length) }))}
      {/* The pill's tray is the module's raised surface (Card): its paint is the module's, the card's sheet only places it. */}
      {look === "pill" && <Card padded={false} className="avatar-pill">
        {order.map((control, index) => at(control, { "--d": delay(index, order.length) }))}
      </Card>}
      {look === "rails" && (["start", "end"] as const).map((side) => (
        <span key={side} className="avatar-rail" data-side={side}>
          {order.filter((control) => RAILS[control][0] === side).sort((a, b) => RAILS[a][1] - RAILS[b][1])
            .map((control) => at(control, { "--d": RAILS[control][1] * 35 + "ms" }))}
        </span>
      ))}
      {look === "orbit" && <>
        <Orbit state={state} shell={shell} size={size} t={t} />
        {low.map((control, index) => at(control, { "--a": ORBIT_LOW[control] + "deg", "--d": delay(index, low.length) }))}
      </>}
    </div>
  );
}

/** A row's place round the orbit from the call's (`current`): 0 at the top, ±1 either side, wrapping round the list. */
export function orbitOffset(index: number, current: number, n: number): number {
  const k = (((index - current) % n) + n) % n;
  return k > n / 2 ? k - n : k;
}

/** The orbit's upper arc: the call's conversation at the top and its neighbours in the list either side; picking a neighbour asks
 *  the call to go there, and the ring turns as it does (each glides along the arc to its new place; the one leaving fades past the
 *  arc's end as the next comes in at the other). The call's own, at the top, opens the whole list, its count on it when some are
 *  past the arc (12, 30…). One that can't be chosen is shown, dimmed. Only the arc and the two places past its ends are drawn. */
function Orbit({ state, shell, size, t }: { state: CallControlsState; shell: CardShell; size: CardSize; t: Translate }) {
  const rows = state.call.participants;
  const n = rows.length;
  const byCall = rows.findIndex((row) => row.threadId === state.call.conversation);
  const current = byCall >= 0 ? byCall : Math.max(0, rows.findIndex((row) => row.selected));
  const open = shell.panel === "conversations";
  const unread = rows.filter((row) => hasUnread(row, null)).length;
  const listName = unread ? t("card.conversationsCountUnread", { n, unread }) : t("card.conversationsCount", { n });
  const past = n - (2 * ORBIT_SIDE + 1);
  return (
    <span className="avatar-orbit" role="group" aria-label={t("card.conversations")}>
      {rows.map((row: ParticipantView, index) => {
        const k = orbitOffset(index, current, n);
        if (Math.abs(k) > ORBIT_SIDE + 1) return null;
        const away = Math.abs(k) > ORBIT_SIDE;
        const unusable = row.switching || !row.available || row.reach === "offline";
        return (
          <span key={row.threadId} className="avatar-control avatar-orbit-item" data-chosen={k === 0 || undefined} data-away={away || undefined}
            aria-hidden={away || undefined} style={{ "--a": 270 + k * ORBIT_STEP + "deg", "--d": Math.abs(k) * 35 + "ms" } as CSSProperties}>
            {k === 0
              // The call's own, at the top: the whole list (every conversation, the ones past the arc too).
              ? <IconButton label={listName} tooltip={false} size={BUTTON[size]} shape="circle" variant="tonal" className={PANEL_TOGGLE} aria-current
                aria-expanded={open} aria-haspopup="dialog" onClick={() => shell.guarded(() => shell.setPanel(open ? null : "conversations"))}>
                <ConversationAvatar row={row} />
                {past > 0 && <Badge appearance="solid" tone="neutral" size="xs" count={n} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
                {past <= 0 && unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
              </IconButton>
              : <IconButton label={row.title} tooltip={false} size={BUTTON[size]} shape="circle" variant="ghost" disabled={unusable || away} tabIndex={away ? -1 : undefined}
                onClick={() => { shell.setPanel(null); shell.run({ command: "select-participant", threadId: row.threadId }); }}>
                <ConversationAvatar row={row} />
              </IconButton>}
          </span>
        );
      })}
    </span>
  );
}

/** ⋯'s panel: the microphone and speaker (the devices panel), open Sidevoice, the card's settings, hide for this call — what
 *  today's compact card keeps in its corner and by its microphone. Plain rows (ghost, neutral: words alone, the Button's rule). */
export function MorePanel({ state, shell, t }: { state: CallControlsState; shell: CardShell; t: Translate }) {
  return (
    <div className="card-panel avatar-more" role="group" aria-label={t("header.menu")}>
      <Button variant="ghost" tone="neutral" size="sm" disabled={!state.call.devices} onClick={() => shell.setPanel("devices")}>{t("card.devices")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "open-app" })}>{t("card.openApp")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "open-settings" })}>{t("card.settings")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "hide" })}>{t("card.hide")}</Button>
    </div>
  );
}
