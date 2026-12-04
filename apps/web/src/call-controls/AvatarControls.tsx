/* The avatar format's controls on a ring round the creature (decided, operator 2026-12-04: D3b's, lib/card-avatar.ts), in place of
 * the compact card it had: four over its head — the conversations' list, back to the call (open Sidevoice's window on the call),
 * the card's settings, × (hide for this call) — and four under it — the microphone, captions, skip, hang up —, on the module's
 * IconButtons. Two open decisions change it (lib/card-avatar.ts): where the transcript's button goes (a fifth over, a fifth under,
 * or in the settings' place), and how the conversations show (the list's button, or a pill of the connected agents' creatures, which
 * then takes the middle over the head).
 *
 * They are in the page while folded (Tab reaches them, which opens the card), shown with the card's `data-expanded`; what they open
 * (the conversations, the transcript) is the card's panel beside it (CallCard.tsx PanelCard). No tooltips on the card (operator,
 * 2026-12-03, decided): each control's name is its accessible name alone, in the card's own words (card.*, toolbar.*, transcript.*). A
 * control that is on wears the dock's colours (IconButton `on`), never the tonal's ochre (operator, 2026-12-04); captions say on and off
 * by their icon alone, as the dock's do. What the card does by itself (captions, a panel) waits out the click guard as the commands do
 * (card-shell.tsx `guarded`). */
import type { CSSProperties, ReactNode } from "react";
import { CaptionsIcon, CaptionsOffIcon, CloseIcon, ConversationsIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, OpenAppIcon, SettingsIcon, SkipIcon,
  TranscriptLinesIcon } from "@sidevoice/ui/icons";
import { Badge, Button, IconButton, IconSwap, StatusDot, type IconButtonSize } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import { ConversationAvatar } from "../features/call/ConversationAvatar";
import { setCaptions, useCaptions } from "../state/captions";
import type { CardSize } from "../state/floating-card";
import type { CardConversations, CardTranscript } from "../lib/card-avatar";
import type { ParticipantView } from "../state/room-types";
import { PANEL_TOGGLE, type CardShell } from "./card-shell";
import type { CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

type RingControl = "conversations" | "openApp" | "settings" | "close" | "transcript" | "mute" | "captions" | "skip" | "hangup";

/** The buttons' size at each of the card's sizes: 24px on the smallest creature (the project's least target), 32px, 40px; the faces in
 *  a pill a step smaller (24px at M too), so the pill stays inside the creature's box. */
const BUTTON: Record<CardSize, IconButtonSize> = { s: "xs", m: "sm", l: "md" };
const FACE: Record<CardSize, IconButtonSize> = { s: "xs", m: "xs", l: "sm" };

/** Each control's angle on the ring round the creature (degrees, 0 at its right, 90 under it, 270 over its head), with the list's
 *  button: D3b's four and four, 40° apart, and the transcript's button by where it goes (lib/card-avatar.ts) — a fifth over or under
 *  (that half 34° apart), or in the settings' place. Neighbours never closer than 31°: their buttons never touch at any size. */
const RING: Record<CardTranscript, Partial<Record<RingControl, number>>> = {
  over: { conversations: 202, openApp: 236, transcript: 270, settings: 304, close: 338, mute: 150, captions: 110, skip: 70, hangup: 30 },
  under: { conversations: 210, openApp: 250, settings: 290, close: 330, mute: 158, captions: 124, transcript: 90, skip: 56, hangup: 22 },
  gear: { conversations: 210, openApp: 250, transcript: 290, close: 330, mute: 150, captions: 110, skip: 70, hangup: 30 },
};
/** With a pill over the head (stack, faces in one pill), the middle there is the conversations': back to the call and × on the ring's
 *  upper flanks, the rest round the feet (170° to 10°) in the dock's order, the transcript beside captions, the card's settings last. */
const FLANKS: Partial<Record<RingControl, number>> = { openApp: 205, close: 335 };
const FEET_ORDER: RingControl[] = ["mute", "captions", "transcript", "skip", "hangup", "settings"];
function withPill(transcript: CardTranscript): Partial<Record<RingControl, number>> {
  const feet = FEET_ORDER.filter((control) => control in RING[transcript]);
  const step = 160 / (feet.length - 1);
  return { ...FLANKS, ...Object.fromEntries(feet.map((control, index) => [control, Math.round(170 - index * step)])) };
}

export function AvatarControls({ transcript = "over", display = "list", size, state, shell, t }: { transcript?: CardTranscript; display?: CardConversations; size: CardSize;
  state: CallControlsState; shell: CardShell; t: Translate }) {
  const call = state.call;
  const captions = useCaptions();
  const muted = !call.micEnabled;
  const button = BUTTON[size];
  const { panel, setPanel, run, guarded } = shell;
  const ringTable = display === "list" ? RING[transcript] : withPill(transcript);
  const count = call.participants.length;
  const unread = call.participants.filter((row) => hasUnread(row, null)).length;
  const listName = unread ? t("card.conversationsCountUnread", { n: count, unread }) : t("card.conversationsCount", { n: count });
  const listOpen = panel === "conversations";
  const toggleList = () => guarded(() => setPanel(listOpen ? null : "conversations"));
  const transcriptOpen = panel === "transcript";
  const muteLabel = muted ? t("card.unmute") : t("card.mute");
  const captionsLabel = t(captions ? "toolbar.captionsHide" : "toolbar.captionsShow");
  // The connected conversations a pill shows: the stack three, the faces in one pill two.
  const faces = display === "list" ? null : facesFor(state, display === "stack" ? 3 : 2);
  // The list's button carries the count where some conversations are not on the ring.
  const hidden = faces && display === "pill" ? faces.hidden : count - 1;

  /** The list's button: the whole list, its count where some are not shown, the unread dot at its foot corner then. */
  const picker = (size: IconButtonSize) => (
    <IconButton key="conversations" label={listName} tooltip={false} size={size} shape="circle" variant="secondary" on={listOpen}
      className={PANEL_TOGGLE} aria-expanded={listOpen} aria-haspopup="dialog" onClick={toggleList}>
      <ConversationsIcon />
      {hidden > 0 && <Badge appearance="solid" tone="neutral" size="xs" count={count} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
      {unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" data-corner={hidden > 0 ? "foot" : undefined} />}
    </IconButton>
  );
  const controls: Record<RingControl, ReactNode> = {
    conversations: picker(button),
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
    // The transcript, beside the card as the list is (the room's own messages: CallCard.tsx CardTranscript).
    transcript: (
      <IconButton key="transcript" label={t(transcriptOpen ? "transcript.hide" : "transcript.show")} tooltip={false} size={button} shape="circle" variant="secondary"
        on={transcriptOpen} className={PANEL_TOGGLE} aria-expanded={transcriptOpen} onClick={() => guarded(() => setPanel(transcriptOpen ? null : "transcript"))}>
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
    // Captions: on and off in the same colours, the icon says which (struck through when off), as the dock's.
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
  // The conversations first (Tab meets them first, as the eye does over the head), then the ring in its order.
  const ring = (Object.entries(ringTable) as Array<[RingControl, number]>);
  return (
    <div className="avatar-controls" data-display={display} data-transcript={transcript} data-ring="" role="group" aria-label={t("card.controls")}>
      {faces && display === "stack" && <Stack faces={faces} label={listName} open={listOpen} unread={unread > 0} count={count} size={size} onToggle={toggleList} t={t} />}
      {faces && display === "pill" && <FacePill faces={faces} shell={shell} size={size} picker={picker(FACE[size])} t={t} />}
      {ring.map(([control, angle], index) => (
        <span key={control} className="avatar-control" data-control={control} style={{ "--a": angle + "deg", "--d": delay(index, ring.length) } as CSSProperties}>{controls[control]}</span>
      ))}
    </div>
  );
}

/** The call's row in the list: the call's conversation, else the selected one, else the first. */
function callIndex(state: CallControlsState): number {
  const rows = state.call.participants;
  const byCall = rows.findIndex((row) => row.threadId === state.call.conversation);
  return byCall >= 0 ? byCall : Math.max(0, rows.findIndex((row) => row.selected));
}

/** A conversation in the pill: its creature, switching the call to it. One that can't be chosen (a switch on the way) is shown, dimmed. */
function Neighbour({ row, size, shell }: { row: ParticipantView; size: CardSize; shell: CardShell }) {
  const unusable = row.switching || !row.available || row.reach === "offline";
  return (
    <IconButton label={row.title} tooltip={false} size={FACE[size]} shape="circle" variant="ghost" disabled={unusable}
      onClick={() => { shell.setPanel(null); shell.run({ command: "select-participant", threadId: row.threadId }); }}>
      <ConversationAvatar row={row} />
    </IconButton>
  );
}

/** The conversations after the call's (round the list) whose agents are connected, the first `shown` of them, and how many others are
 *  not shown. */
export function facesFor(state: CallControlsState, shown: number) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
  const others = rows.map((_, step) => rows[(current + 1 + step) % n]).slice(0, Math.max(0, n - 1));
  // Connected: listed available and reachable. (A switch on the way marks every row: they stay, disabled, rather than leave the row.)
  const connected = others.filter((row) => row.available && row.reach !== "offline");
  const faces = connected.slice(0, shown);
  return { faces, hidden: others.length - faces.length };
}
type Faces = ReturnType<typeof facesFor>;

/** The stack: one pill over the head, the list's icon and the connected agents' creatures overlapped beside it (three at most, their
 *  count past that); the whole pill is the list's button. Says who is there without a button each. */
function Stack({ faces, label, open, unread, count, size, onToggle, t }: { faces: Faces; label: string; open: boolean; unread: boolean; count: number; size: CardSize;
  onToggle(): void; t: Translate }) {
  const more = count - 1 - faces.faces.length;
  return (
    <span className="avatar-strip" role="group" aria-label={t("card.conversations")}>
      <span className="avatar-control avatar-stack-place" data-control="conversations" data-place="xy" style={{ "--x": 0, "--y": -1, "--d": "0ms" } as CSSProperties}>
        <Button variant="secondary" size="sm" className={"avatar-stack " + PANEL_TOGGLE} data-size={size} aria-label={label} aria-expanded={open} aria-haspopup="dialog"
          data-on={open || undefined} onClick={onToggle}>
          <ConversationsIcon />
          {faces.faces.length > 0 && <span className="avatar-stack-faces" aria-hidden="true">
            {faces.faces.map((row) => <span key={row.threadId} className="avatar-stack-face"><ConversationAvatar row={row} /></span>)}
          </span>}
          {more > 0 && <span className="avatar-stack-more" aria-hidden="true">+{more}</span>}
          {unread && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
        </Button>
      </span>
    </span>
  );
}

/** Faces in one pill: the next two connected agents' creatures side by side in one raised pill over the head, each switching the call,
 *  and the list's button at its end (its count where some are not shown). */
function FacePill({ faces, shell, size, picker, t }: { faces: Faces; shell: CardShell; size: CardSize; picker: ReactNode; t: Translate }) {
  return (
    <span className="avatar-strip" role="group" aria-label={t("card.conversations")}>
      <span className="avatar-control avatar-stack-place" data-control="conversations" data-place="xy" style={{ "--x": 0, "--y": -1, "--d": "0ms" } as CSSProperties}>
        <span className="avatar-facepill">
          {faces.faces.map((row) => <Neighbour key={row.threadId} row={row} size={size} shell={shell} />)}
          {picker}
        </span>
      </span>
    </span>
  );
}
