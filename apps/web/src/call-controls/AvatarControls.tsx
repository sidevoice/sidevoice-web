/* The avatar format's controls on a ring round the creature (decided, operator 2026-12-04: D3b's), in place of the compact card it
 * had: four over its head — the conversations' list, back to the call (open Sidevoice's window on the call),
 * the card's settings, × (hide for this call) — and four under it — the microphone, captions, skip, hang up —, on the module's
 * IconButtons; and under it, right after skip, where the app offers the transcript's own window, the transcript's button (decided
 * 2026-12-04: it opens and closes that window, host.ts `transcript`). The conversations are the list's button alone, the rail's
 * count on its corner (decided).
 *
 * They are in the page while folded (Tab reaches them, which opens the card), shown with the card's `data-expanded`; what they open
 * (the conversations) is the card's panel beside it (CallCard.tsx PanelCard). No tooltips on the card (operator,
 * 2026-12-03, decided): each control's name is its accessible name alone, in the card's own words (card.*, toolbar.*, transcript.*). A
 * control that is on wears the dock's colours, never the tonal's look (operator, 2026-12-04): a panel open and muted by IconButton `on`,
 * captions the dock's soft violet and hanging up the dock's red (call-card.css). What the card does by itself (captions, a panel) waits out the click guard as the commands do
 * (card-shell.tsx `guarded`). */
import type { CSSProperties, ReactNode } from "react";
import { CaptionsIcon, CaptionsOffIcon, CloseIcon, ConversationsIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, OpenAppIcon, SettingsIcon, SkipIcon,
  TranscriptLinesIcon } from "@sidevoice/ui/icons";
import { Badge, IconButton, IconSwap, StatusDot, type IconButtonSize } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import { setCaptions, useCaptions } from "../state/captions";
import type { CardSize } from "../state/floating-card";
import { PANEL_TOGGLE, type CardShell } from "./card-shell";
import type { CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

type RingControl = "conversations" | "openApp" | "settings" | "close" | "transcript" | "mute" | "captions" | "skip" | "hangup";

/** The buttons' size at each of the card's sizes: 24px on the smallest creature (the project's least target), 32px, 40px. */
const BUTTON: Record<CardSize, IconButtonSize> = { s: "xs", m: "sm", l: "md" };
/** The list beside the creature, which the list's button controls (CallCard.tsx). */
export const CARD_LIST_ID = "card-conversations-list";

/** Each control's angle on the ring round the creature (degrees, 0 at its right, 90 under it, 270 over its head), with the list's
 *  button: D3b's four and four, 40° apart; with the transcript's button, five under, 34° apart. Neighbours never closer than 31°: their
 *  buttons never touch at any size. */
const OVER: Partial<Record<RingControl, number>> = { conversations: 210, openApp: 250, settings: 290, close: 330 };
const UNDER: Partial<Record<RingControl, number>> = { mute: 150, captions: 110, skip: 70, hangup: 30 };
const UNDER_WITH_TRANSCRIPT: Partial<Record<RingControl, number>> = { mute: 158, captions: 124, skip: 90, transcript: 56, hangup: 22 };
export function AvatarControls({ size, state, shell, t }: { size: CardSize; state: CallControlsState; shell: CardShell; t: Translate }) {
  const call = state.call;
  const captions = useCaptions();
  const muted = !call.micEnabled;
  const button = BUTTON[size];
  const { panel, setPanel, run, guarded } = shell;
  // The transcript's button only where the app offers its window.
  const transcript = !!state.transcript;
  const ringTable = { ...OVER, ...(transcript ? UNDER_WITH_TRANSCRIPT : UNDER) };
  const count = call.participants.length;
  const unread = call.participants.filter((row) => hasUnread(row, null)).length;
  const listName = unread ? t("card.conversationsCountUnread", { n: count, unread }) : t("card.conversationsCount", { n: count });
  const listOpen = panel === "conversations";
  const toggleList = () => guarded(() => setPanel(listOpen ? null : "conversations"));
  const transcriptOpen = !!state.transcript?.open;
  const muteLabel = muted ? t("card.unmute") : t("card.mute");
  const captionsLabel = t(captions ? "toolbar.captionsHide" : "toolbar.captionsShow");
  // The list's button carries the count of the conversations, as the rail does, where there is more than the call's.
  const hidden = count - 1;

  /** The list's button: the whole list, its count where some are not shown, the unread dot at its foot corner then. */
  const picker = (
    <IconButton key="conversations" label={listName} tooltip={false} size={button} shape="circle" variant="secondary" on={listOpen}
      className={PANEL_TOGGLE} aria-expanded={listOpen} aria-haspopup="dialog" aria-controls={listOpen ? CARD_LIST_ID : undefined} onClick={toggleList}>
      <ConversationsIcon />
      {/* The rail's count (ConversationSidebar: the accent's solid Badge, xs, ringed), on the button's own corner. */}
      {hidden > 0 && <Badge tone="accent" appearance="solid" size="xs" count={count} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
      {unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" data-corner={hidden > 0 ? "foot" : undefined} />}
    </IconButton>
  );
  const controls: Record<RingControl, ReactNode> = {
    conversations: picker,
    // Back to the call: Sidevoice's window, on the call (the app's own "open Sidevoice"); what is open on the card closes.
    openApp: (
      <IconButton key="openApp" label={t("card.openApp")} tooltip={false} size={button} shape="circle" variant="secondary" onClick={() => { setPanel(null); run({ command: "open-app" }); }}>
        <OpenAppIcon />
      </IconButton>
    ),
    settings: (
      <IconButton key="settings" label={t("card.settings")} tooltip={false} size={button} shape="circle" variant="secondary" onClick={() => { setPanel(null); run({ command: "open-settings" }); }}>
        <SettingsIcon />
      </IconButton>
    ),
    close: (
      <IconButton key="close" label={t("card.hide")} tooltip={false} size={button} shape="circle" variant="secondary" onClick={() => run({ command: "hide" })}>
        <CloseIcon />
      </IconButton>
    ),
    // The transcript's own window, shown or put away by the app (host.ts `transcript`); on while it shows.
    transcript: (
      <IconButton key="transcript" label={t("transcript.title")} tooltip={false} size={button} shape="circle" variant="secondary"
        on={transcriptOpen} aria-pressed={transcriptOpen} onClick={() => run({ command: "toggle-transcript" })}>
        <TranscriptLinesIcon />
      </IconButton>
    ),
    // Muted: the dock's muted pair (the danger's soft fill, the muted red), not a red icon on white alone.
    mute: (
      <IconButton key="mute" label={muteLabel} tooltip={false} size={button} shape="circle" variant="secondary" tone={muted ? "danger" : "neutral"} on={muted} aria-pressed={muted}
        aria-description={state.muteShortcut ? t("card.shortcut", { action: muteLabel, shortcut: state.muteShortcut }) : undefined} disabled={call.micDisabled} onClick={() => run({ command: "toggle-mute" })}>
        <IconSwap show={muted ? "off" : "on"} faces={{ on: <MicrophoneIcon />, off: <MicrophoneOffIcon /> }} />
        {/* A microphone that gives no sound though it is not muted: the dock's mark, its amber dot on the rim. */}
        {call.micSilent && !muted && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
      </IconButton>
    ),
    // Captions: on, the dock's soft violet (call-card.css), as well as the icon (struck through when off).
    captions: (
      <IconButton key="captions" label={captionsLabel} tooltip={false} size={button} shape="circle" variant="secondary" aria-pressed={captions}
        onClick={() => guarded(() => setCaptions(!captions))}>
        <IconSwap show={captions ? "on" : "off"} faces={{ on: <CaptionsIcon />, off: <CaptionsOffIcon /> }} />
      </IconButton>
    ),
    skip: (
      <IconButton key="skip" label={t("card.skip")} tooltip={false} size={button} shape="circle" variant="secondary" disabled={!call.canSkip}
        onClick={() => run({ command: "skip-reply" })}>
        <SkipIcon />
      </IconButton>
    ),
    hangup: (
      <IconButton key="hangup" label={t("card.hangUp")} tooltip={false} size={button} shape="circle" variant="danger" onClick={() => run({ command: "hang-up" })}>
        <HangupIcon />
      </IconButton>
    ),
  };

  // Out from the middle: the controls nearest the creature's middle come first, 30ms apart.
  const delay = (index: number, of: number) => `${Math.round(Math.abs(index - (of - 1) / 2) * 30)}ms`;
  // The ring in its order: the conversations first (Tab meets them first, as the eye does over the head).
  const ring = (Object.entries(ringTable) as Array<[RingControl, number]>);
  return (
    <div className="avatar-controls" data-ring="" role="group" aria-label={t("card.controls")}>
      {ring.map(([control, angle], index) => (
        <span key={control} className="avatar-control" data-control={control} style={{ "--a": angle + "deg", "--d": delay(index, ring.length) } as CSSProperties}>{controls[control]}</span>
      ))}
    </div>
  );
}
