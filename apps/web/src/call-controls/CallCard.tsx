/* The desktop app's floating call card (sidevoice/sidevoice-desktop#4, redesigned in sidevoice-web#88): a call surface
 * that floats over the person's other apps while the room's window is not in front. Three formats, picked in Settings →
 * Floating card (state/floating-card.ts), as closed on 2026-10-19 (sidevoice-playground#131,
 * briefs/UX-DECISIONS-2026-10-19.md "Call card: final"):
 *
 * - the title card: the conversation's avatar, its title, machine and model, what is happening, and your
 *   wave; near the pointer, today's call controls. Its captions are the stage's voice text, docked over or under it.
 * - the picture-in-picture (default): the room's own stage tile (StageTile) under the room's title block, and the room's call bar
 *   (CardCallBar) under it. Its captions are the stage's voice text, under its creature.
 * - just the avatar: the conversation's creature, on nothing; the stage's voice text docked over or under it; the
 *   pointer on the creature shows, right under it (past the voice text where it opens below), a compact card: the
 *   title card's first row and its controls row, nothing between (sidevoice-playground#131, "C1: the compact card").
 *
 * Every format: the conversations control (their mark, how many, ▾) right after the title, whose list drops from it; ×
 * always (hidden for this call), the gear and "open Sidevoice" near the pointer; captions on the card's own toggle
 * (state/captions.ts, shared with the room's call bar). What opens from the card (captions, lists) opens toward the
 * screen's middle (`place`). The room's components draw on the card's own store (card-room.ts); the host's state and the
 * plumbing are card-shell.tsx. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { CaptionsIcon, CaptionsOffIcon, ChevronIcon, CloseIcon, ConversationsIcon, HangupIcon, HarnessIcon, MachinesIcon, MicrophoneIcon, MicrophoneOffIcon, OpenAppIcon, SettingsIcon, SkipIcon, StateGlyph, type StateGlyphKind } from "@sidevoice/ui/icons";
import { Badge, StatusDot } from "@sidevoice/ui/primitives";
import { VoiceBars } from "../features/conversation/VoiceBars";
import { ConversationPicker, DevicePicker, useCardShell, useHostState, useWave, type CardShell } from "./card-shell";
import { hasUnread, moodText } from "../features/call/conversation-state";
import { ConversationAvatar } from "../features/call/ConversationAvatar";
import { useConversationAvatar, useConversationAvatars, useMovingCopy } from "../features/call/conversation-avatars";
import { CharacterAvatar } from "../features/avatar/CharacterAvatar";
import { WantedPoster } from "../features/avatar/WantedPoster";
import { avatarFor, avatarTone, SIDEVOICE_MASCOT, type AvatarSpec } from "../features/avatar/avatar-spec";
import { avatarColor } from "../features/avatar/bicho-draw";
import { DockedVoice, StageTile } from "../features/call/CallStage";
import { TurnFollowsCall } from "../features/conversation/TurnPill";
import { CardCallBar } from "../features/call/CallToolbar";
import { useStageConversation } from "../features/call/stage-view";
import { setCaptions, useCaptions } from "../state/captions";
import { CARD_WIDTHS, PIP_MIN_HEIGHT, PIP_MIN_WIDTH, useFloatingCard, type CardFormat, type CardSize } from "../state/floating-card";
import type { ParticipantView } from "../state/room-types";
import type { CallControlsHost, CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

export { CARD_MARGIN, CLICK_GUARD_MS, DRAG_THRESHOLD_PX, HIDE_DELAY_MS, PANEL_CLOSE_MS, SHOW_DELAY_MS, WAVE_SAMPLE_MS, duration } from "./card-shell";
import { CARD_MARGIN } from "./card-shell";
import { avatarColumn, voiceMax } from "./voice-centre";
import { openNeed, openSide, type OpenSide } from "./open-side";
import { useCardAvatar, useCardConversations, useCardList, useCardMuted, useCardOffline, type CardAvatar, type CardOffline, type D3Variant } from "../lib/card-avatar";
import { AvatarControls, MorePanel } from "./AvatarControls";
import { useDockedCaptionsType } from "../features/call/StageVoice";
import { keyboardFocus } from "@sidevoice/ui";

type Place = NonNullable<CallControlsState["place"]>;
const UPPER_RIGHT: Place = { vertical: "upper", horizontal: "right" };

export function CallCard({ host, t }: { host: CallControlsHost; t: Translate }) {
  const state = useHostState(host);
  const prefs = useFloatingCard();
  if (!state || !state.call.joined) return null;
  // Each call gets a card of its own: nothing of the last one (a panel, the wave, a drag) carries over; nor of another
  // format.
  // The person's pill follows the call's microphone here, as it always did (the avatar format shows it with no bar beside it).
  return <TurnFollowsCall.Provider value><FloatingCard key={(state.call.since ?? "call") + prefs.format} host={host} state={state} format={prefs.format} size={prefs.size} t={t} /></TurnFollowsCall.Provider>;
}

/** Who the card shows: the call's conversation; else the first in the list; else Sidevoice's own mascot. */
function useCardAgent(state: CallControlsState): { threadId: string | null; spec: AvatarSpec } {
  const threadId = state.call.conversation ?? state.call.participants[0]?.threadId ?? null;
  return { threadId, spec: threadId ? avatarFor(threadId) : SIDEVOICE_MASCOT };
}

function FloatingCard({ host, state, format, size, t }: { host: CallControlsHost; state: CallControlsState; format: CardFormat; size: CardSize; t: Translate }) {
  const custom = format === "pip" && state.size ? state.size : null;
  // The avatar's controls (an open decision, lib/card-avatar.ts): today's compact card under the creature, or drawn on it (where a
  // tap on the creature brings them out too: a touch has no hover).
  const avatarLook = useCardAvatar();
  const onCreature = format === "avatar" && avatarLook !== "current";
  const shell = useCardShell(host, state, format === "pip" && host.resize ? { minWidth: PIP_MIN_WIDTH + 2 * CARD_MARGIN, minHeight: PIP_MIN_HEIGHT + 2 * CARD_MARGIN } : undefined, format === "avatar", onCreature);
  const place = state.place ?? UPPER_RIGHT;
  const captions = useCaptions();
  const width = custom ? custom.width - 2 * CARD_MARGIN : CARD_WIDTHS[format][size];
  const style = { "--card-w": width + "px", ...(custom ? { "--card-h": custom.height - 2 * CARD_MARGIN + "px" } : {}) } as CSSProperties;
  // What opens from the card — captions, the person's pill, a list — opens below it unless the screen has no room there (open-side.ts).
  const open = openSide(state.place, state.room, openNeed(format, onCreature, !!custom));
  // Where the avatar's list opens (an open decision, lib/card-avatar.ts `card-list`): under or over it as everything else, or in a
  // panel beside it — on its left, on its right where the screen has no room on the left.
  const listAt = useCardList();
  const side = onCreature && listAt === "side" ? sideFor(state.room, size) : null;
  const drawnPanel = shell.panel;
  const body = format === "card" ? <TitleCard state={state} shell={shell} t={t} />
    : format === "pip" ? <PictureCard host={host} state={state} shell={shell} place={place} open={open} sized={!!custom} t={t} />
      : <AvatarCard state={state} shell={shell} look={avatarLook} panel={drawnPanel} side={side} size={size} t={t} />;
  return (
    <div ref={shell.card} className="floating-card" data-format={format} data-size={custom ? "custom" : size} data-open={open}
      data-side={place.horizontal} data-expanded={shell.expanded || undefined} data-flow={shell.flow || undefined} data-dragging={shell.dragging || undefined} data-captions={captions ? "on" : "off"}
      data-avatar-look={onCreature ? avatarLook : undefined} data-panel={drawnPanel ?? undefined} data-list={side && drawnPanel ? side : undefined} style={style} {...shell.handlers}>
      {body}
      {shell.panel && format === "card" && <PanelCard state={state} shell={shell} t={t} />}
      {shell.panel && format === "pip" && (!custom || open === "up") && <PanelCard state={state} shell={shell} t={t} />}
      {format === "card" && captions && <div className="docked-voice card-voice"><DockedVoice /></div>}
    </div>
  );
}

// ---------- what every format has ----------

/** The header's unread cue: the list's own "!" (the avatars' tag, bichos .bang) on the control's corner. Decorative: the
 *  control's name says how many conversations have unread replies. */
function UnreadBang() {
  return <span className="card-unread-bang" aria-hidden="true"><svg viewBox="-10.5 -13.5 21 27"><rect x="-9" y="-12" width="18" height="24" rx="6" /><text y="7" textAnchor="middle">!</text></svg></span>;
}

/** The way to the other conversations: their mark, how many, and ▾ (▴ while the list is down), right after the title. */
function ConversationsButton({ state, shell, t }: { state: CallControlsState; shell: CardShell; t: Translate }) {
  const count = state.call.participants.length;
  const open = shell.panel === "conversations";
  const unread = state.call.participants.filter((row) => hasUnread(row, null)).length;
  const name = unread ? t("card.conversationsCountUnread", { n: count, unread }) : t("card.conversationsCount", { n: count });
  return (
    <button type="button" className="card-conversations-button" aria-expanded={open} aria-haspopup="dialog"
      aria-label={name} onClick={() => shell.setPanel(open ? null : "conversations")}>
      <ConversationsIcon size={14} /><span>{count}</span><ChevronIcon size={12} className="card-conversations-chevron" />
      {unread > 0 && <UnreadBang />}
    </button>
  );
}

/** The open list or devices panel. It sits against the control that opened it: after the card (A1, the picture at a preset size), under the
 *  header of a resized picture (CardHeading), under/over the avatar's compact card, or beside the avatar (AvatarCard). */
function PanelCard({ state, shell, t }: { state: CallControlsState; shell: CardShell; t: Translate }) {
  return (
    <div className="call-card card-panel-card">
      {shell.panel === "conversations" && <Conversations state={state} shell={shell} t={t} />}
      {shell.panel === "devices" && <DevicePicker call={state.call} run={shell.run} onDone={() => shell.setPanel(null)} t={t} />}
      {shell.panel === "more" && <MorePanel state={state} shell={shell} t={t} />}
    </div>
  );
}

/** The side panel's width at each of the card's sizes (call-card.css --side-w), and the gap to the creature. */
export const SIDE_PANEL: Record<CardSize, number> = { s: 184, m: 208, l: 232 };
const SIDE_GAP = 6;
/** Which side of the creature the side panel opens on: its left while the screen has room there for it (the host's `room`; none
 *  told, the left), else its right — or the left after all where the right has even less. */
export function sideFor(room: CallControlsState["room"], size: CardSize): "left" | "right" {
  const need = SIDE_PANEL[size] + SIDE_GAP;
  if (!room || room.left >= need) return "left";
  return room.right >= need || room.right > room.left ? "right" : "left";
}

function Conversations({ state, shell, t }: { state: CallControlsState; shell: CardShell; t: Translate }) {
  return (
    <ConversationPicker call={state.call} t={t}
      // The call can only go to a conversation that is there; the room browses the others.
      disabled={(row) => row.switching || !row.available || row.reach === "offline"}
      lead={(row: ParticipantView) => <ConversationAvatar row={row} />}
      onSelect={(threadId) => { shell.setPanel(null); shell.run({ command: "select-participant", threadId }); }} />
  );
}

/** × (always), and near the pointer the gear (Settings → Floating card) and "open Sidevoice". */
function CardActions({ shell, t, close = true }: { shell: CardShell; t: Translate; close?: boolean }) {
  return (
    <span className="card-actions">
      <span className="card-actions-hover">
        <button type="button" className="card-action" aria-label={t("card.openApp")} onClick={() => shell.run({ command: "open-app" })}>
          <OpenAppIcon size={15} />
        </button>
        <button type="button" className="card-action" aria-label={t("card.settings")} onClick={() => shell.run({ command: "open-settings" })}>
          <SettingsIcon size={15} />
        </button>
      </span>
      {close && <button type="button" className="card-action card-hide" aria-label={t("card.hide")} onClick={() => shell.run({ command: "hide" })}>
        <CloseIcon size={15} />
      </button>}
    </span>
  );
}

/** The agent's creature, as the stage draws it for its conversation, in the same state as every copy of it; moving, as the
 *  stage's does (where the GPU moves it). */
function CardFigure({ state, size, label, away = null }: { state: CallControlsState; size: "small" | "stage"; label?: string; away?: Exclude<CardOffline, "today" | "wanted"> | null }) {
  const agent = useCardAgent(state);
  const avatars = useConversationAvatars();
  const avatar = useConversationAvatar(agent.threadId);
  useMovingCopy(agent.threadId);
  // Unreachable, in an offline look of the avatar's (an open decision, lib/card-avatar.ts): the creature drawn whole and still rather
  // than its grey face (sign, dim, chip: CSS dims it).
  const shown = useMemo(() => away === null ? avatar : { ...avatar, mood: "idle" as const, work: undefined, idle: "quiet", unread: false }, [avatar, away]);
  // The avatar's creature stands on nothing: framed whole, so no act it plays is cut at its box's edge. The title card's is a face in its chip,
  // stepped back as far as its acts need (creature/extent.ts): never cut at the chip's edge either.
  return <CharacterAvatar spec={agent.spec} state={shown} size={size} mouth={away ? "still" : "playback"} label={label} live={away === null} liveFace={size === "stage" ? "whole" : true}
    mouthLevel={agent.threadId && !away ? avatars.mouth(agent.threadId) : undefined} />;
}

type Away = "offline" | "reconnecting";

/** The sign on an unreachable or reconnecting creature (the offline looks, lib/card-avatar.ts), inside its box: the compact card's
 *  state line — offline's glyph or the idle dot, and its words — on a small card of the card's own ground (sign: as the compact card
 *  drew it), or a status Badge over its feet (dim; chip, which stays while the short ring is out round it). For the eye: AvatarCard's
 *  live region says it. */
function AwaySign({ away, look, size, t }: { away: Away; look: Exclude<CardOffline, "today" | "wanted">; size: CardSize; t: Translate }) {
  const words = away === "offline" ? t("state.offline") : t("card.reconnecting");
  const glyph = away === "offline" ? <StateGlyph kind="offline" size={14} /> : <StatusDot kind="idle" size="sm" />;
  if (look === "sign") {
    return <span className="call-card avatar-away" data-look={look} aria-hidden="true"><span className="card-state">{glyph}{words}</span></span>;
  }
  return (
    <span className="avatar-away" data-look={look} aria-hidden="true">
      <Badge status={away === "offline" ? "disconnected" : "pending"} appearance="soft" size={size === "s" ? "xs" : "sm"} tooltip={false}>{words}</Badge>
    </span>
  );
}

// ---------- A1: the title card ----------

/** Your microphone: the last samples of its level; flat and crossed out when muted, flat while reconnecting. */
function YourWave({ level, muted, still, t }: { level: number; muted: boolean; still: boolean; t: Translate }) {
  const levels = useWave(level, muted);
  // A VoiceBars meter, 16px at the tallest: each bar one of the last samples, drawn with transforms only (a height per sample laid out
  // and repainted the card 10 times a second, desktop#149); muted or reconnecting, flat.
  return <VoiceBars variant="meter" size={16} className="your-wave" levels={muted || still ? [] : levels.map((sample) => sample / 100)}
    data-muted={muted || undefined} data-still={still || undefined} role="img" aria-label={muted ? t("card.youAreMuted") : t("card.yourMicrophone")} />;
}

/** The icon the state line leads with, in the state's colour (StateGlyph): what the agent acts out, or you muted. Resting, present and
 *  reconnecting are told by the plain dot. */
function stateGlyph(mood: CallControlsState["call"]["mood"], muted: boolean, reconnecting: boolean): StateGlyphKind | null {
  if (reconnecting) return null;
  if (muted) return "muted";
  return mood === "listening" || mood === "speaking" || mood === "working" || mood === "holding" || mood === "offline" ? mood : null;
}

/** What is happening, in one line, with its icon: you muted, the call reconnecting, else what the agent acts out (an offline agent
 *  says so, in every format). */
function StateLine({ state, t }: { state: CallControlsState; t: Translate }) {
  const call = state.call;
  const muted = !call.micEnabled;
  const reconnecting = call.busy;
  const line = reconnecting ? t("card.reconnecting") : muted ? t("card.youAreMuted") : moodText(call.mood, t);
  const glyph = stateGlyph(call.mood, muted, reconnecting);
  return <span className="card-state" data-mood={reconnecting ? "reconnecting" : muted ? "muted" : call.mood}>{glyph ? <StateGlyph kind={glyph} size={14} /> : <StatusDot kind="idle" size="sm" />}{line}</span>;
}

/** A1's two rows; `compact` (just the avatar's card) keeps A1's first row without the face, the machine, the state and your
 *  wave, over A1's controls row, which is always out. */
function TitleCard({ state, shell, t, compact = false }: { state: CallControlsState; shell: CardShell; t: Translate; compact?: boolean }) {
  const call = state.call;
  const { panel, setPanel, expanded, run } = shell;
  const muted = !call.micEnabled;
  const reconnecting = call.busy;
  const captions = useCaptions();
  const selected = call.participants.find((participant) => participant.selected);
  const agent = useCardAgent(state);
  const muteLabel = muted ? t("card.unmute") : t("card.mute");
  const tone = agent.threadId ? avatarColor(agent.spec) : undefined;
  return (
    <div ref={compact ? undefined : shell.body} className={"call-card title-card" + (compact ? " compact-card" : "")} data-expanded={expanded || undefined}>
      <div className="card-row">
        {!compact && <span className="card-face" style={tone ? avatarTone(tone) as CSSProperties : undefined}>
          <CardFigure state={state} size="small" label={t("stage.agentState", { title: call.title, state: moodText(call.mood, t) })} />
        </span>}
        <div className="card-who">
          <span className="card-title">
            <span className="card-title-text" title={call.title} translate="no">{call.title}</span>
            <ConversationsButton state={state} shell={shell} t={t} />
          </span>
          {!compact && <span className="card-sub">{[
            selected?.machine && <span key="machine" className="card-machine"><MachinesIcon size={11} /> <span>{selected.machine}</span></span>,
            (selected?.harness || selected?.model) && <span key="harness" className="card-harness">{selected?.harness && <HarnessIcon harness={selected.harness} size={11} />} <span>{[selected?.model, selected?.effort].filter(Boolean).join(" · ")}</span></span>,
          ].filter(Boolean).flatMap((part, i) => (i ? [<span key={"dot" + i} aria-hidden="true">·</span>, part] : [part]))}</span>}
          <StateLine state={state} t={t} />
        </div>
        {!compact && <YourWave level={state.level} muted={muted} still={reconnecting} t={t} />}
      </div>
      <span className="card-corner"><CardActions shell={shell} t={t} /></span>

      {(expanded || compact) && (
        <div className="card-controls">
          <span className="card-mic" data-muted={muted || undefined}>
            <button type="button" className="card-devices" aria-expanded={panel === "devices"} aria-label={t("card.devices")}
              onClick={() => setPanel(panel === "devices" ? null : "devices")} disabled={!call.devices}>
              <ChevronIcon size={13} />
            </button>
            <button type="button" className="card-mute" aria-pressed={muted} disabled={call.micDisabled}
              aria-label={muteLabel} aria-description={state.muteShortcut ? t("card.shortcut", { action: muteLabel, shortcut: state.muteShortcut }) : undefined}
              onClick={() => run({ command: "toggle-mute" })}>
              {muted ? <MicrophoneOffIcon size={17} /> : <MicrophoneIcon size={17} />}
            </button>
          </span>
          <button type="button" className="card-captions" aria-pressed={captions}
            aria-label={t(captions ? "toolbar.captionsHide" : "toolbar.captionsShow")} onClick={() => setCaptions(!captions)}>
            {captions ? <CaptionsIcon size={17} /> : <CaptionsOffIcon size={17} />}
          </button>
          <button type="button" className="card-skip" disabled={!call.canSkip} aria-label={t("card.skip")} onClick={() => run({ command: "skip-reply" })}>
            <SkipIcon size={17} />
          </button>
          <button type="button" className="card-hangup" aria-label={t("card.hangUp")} onClick={() => run({ command: "hang-up" })}>
            <HangupIcon size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- B1: the picture-in-picture ----------

/** The room's title block for the call's conversation: its title, then its machine on the line under it (`machine`). */
function CardHeading({ state, shell, t, panelBelow = false }: { state: CallControlsState; shell: CardShell; t: Translate; panelBelow?: boolean }) {
  const stage = useStageConversation();
  const title = stage.title || state.call.title;
  const host = stage.row?.machine ?? state.call.participants.find((row) => row.selected)?.machine ?? null;
  return (
    <header className="card-heading" translate="no">
      <span className="card-heading-name">
        <span className="card-heading-title" title={title}>{title}</span>
        <ConversationsButton state={state} shell={shell} t={t} />
      </span>
      {host && <span className="stage-machine"><MachinesIcon size={12} /><span>{host}</span></span>}
      <StateLine state={state} t={t} />
      <CardActions shell={shell} t={t} />
      {panelBelow && shell.panel && <PanelCard state={state} shell={shell} t={t} />}
    </header>
  );
}

/** The resize grip, in the corner toward the screen's middle: the host follows the pointer and keeps the size. */
function ResizeGrip({ host, place }: { host: CallControlsHost; place: Place }) {
  const edge = ((place.vertical === "upper" ? "s" : "n") + (place.horizontal === "right" ? "w" : "e")) as "nw" | "ne" | "sw" | "se";
  const active = useRef<number | null>(null);
  if (!host.resize) return null;
  return <span className="card-grip" data-edge={edge} aria-hidden="true"
    onPointerDown={(event) => { if (event.button > 0) return; active.current = event.pointerId; event.currentTarget.setPointerCapture?.(event.pointerId); host.resize!("start", edge); }}
    onPointerMove={(event) => { if (active.current === event.pointerId) host.resize!("move", edge); }}
    onPointerUp={(event) => { if (active.current !== event.pointerId) return; active.current = null; host.resize!("end", edge); }}
    onPointerCancel={() => { if (active.current === null) return; active.current = null; host.resize!("end", edge); }} />;
}

/** A label of an icon and words never shows as its icon alone (playground callcard.mjs `noStubs`): with fewer than about three
 *  characters of its words in view, the stage's model badge goes whole. Read again as the stage is resized. */
function useNoStubs(stage: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const read = () => {
      for (const label of node.querySelectorAll<HTMLElement>(".stage-badge")) {
        label.style.visibility = "";
        const text = label.querySelector<HTMLElement>(":scope > span:last-child");
        if (!text || getComputedStyle(label).display === "none") continue;
        const least = parseFloat(getComputedStyle(text).fontSize) * 0.55 * 3;
        if (text.clientWidth < Math.min(least, text.scrollWidth)) label.style.visibility = "hidden";
      }
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    const tile = node.querySelector(".stage-tile");
    if (tile) observer.observe(tile);
    return () => observer.disconnect();
  }, [stage]);
}

function PictureCard({ host, state, shell, place, open, sized, t }: { host: CallControlsHost; state: CallControlsState; shell: CardShell; place: Place; open: OpenSide; sized: boolean; t: Translate }) {
  const stage = useRef<HTMLDivElement>(null);
  useNoStubs(stage);
  return (
    <div ref={shell.body} className="picture-card" data-sized={sized || undefined}>
      <CardHeading state={state} shell={shell} t={t} panelBelow={sized && open === "down"} />
      <div ref={stage} className="picture-stage"><StageTile card /></div>
      <CardCallBar />
      <ResizeGrip host={host} place={place} />
    </div>
  );
}

// ---------- C1: just the avatar ----------

/** Once open, the compact card holds while the pointer is anywhere in its hull: the box around the creature and the card, and the
 *  gaps between them, HULL_PX wider all round. Crossing the gap never folds it; leaving the hull does, after the usual delay
 *  (operator, 2026-10-20). */
const HULL_PX = 16;
function inHull(root: HTMLElement | null, event: { clientX: number; clientY: number }): boolean {
  if (!root) return false;
  const boxes = [...root.querySelectorAll(".avatar-figure, .avatar-controls, .avatar-compact .compact-card, .avatar-compact .card-panel-card, .avatar-side .card-panel-card")].map((node) => node.getBoundingClientRect()).filter((box) => box.width && box.height);
  if (!boxes.length) return false;
  return event.clientX >= Math.min(...boxes.map((box) => box.left)) - HULL_PX && event.clientX <= Math.max(...boxes.map((box) => box.right)) + HULL_PX
    && event.clientY >= Math.min(...boxes.map((box) => box.top)) - HULL_PX && event.clientY <= Math.max(...boxes.map((box) => box.bottom)) + HULL_PX;
}

/** A box's laid-out width, its fractions kept (a text is rarely whole pixels wide); its offsetWidth where nothing is laid out (a test's
 *  DOM). Never a transform's: the voice cards pop in scaled, the boxes round them do not. */
const widthOf = (element: HTMLElement) => parseFloat(getComputedStyle(element).width) || element.offsetWidth;

function AvatarCard({ state, shell, look, panel, side, size, t }: { state: CallControlsState; shell: CardShell; look: CardAvatar; panel: CardShell["panel"];
  side: "left" | "right" | null; size: CardSize; t: Translate }) {
  const captions = useCaptions();
  // The captions are the room's lower third (operator, 2026-12-04, decided): the stage's own cards in its own look, docked under (or
  // over) the creature, at the stage's type scaled by the person's size (StageVoice).
  const captionsType = useDockedCaptionsType();
  // Today's compact card under the creature, or the controls drawn on it (an open decision, lib/card-avatar.ts); how the conversations
  // show over its head; where the muted mark sits.
  const onCreature = look !== "current";
  const display = useCardConversations();
  const mutedAt = useCardMuted();
  // `panel`: the one open — under (or over) the creature in the compact card's slot, or beside it (`side`).
  const panelOpen = panel !== null;
  const besidePanel = panelOpen && side !== null;
  // While the call can't reach the agent (an open decision, lib/card-avatar.ts `card-offline`): unreachable (the agent offline) or
  // the call reconnecting; how the creature and its sign look then.
  const offlineLook = useCardOffline();
  const agent = useCardAgent(state);
  const figure = useConversationAvatar(agent.threadId);
  const away: Away | null = state.call.busy && state.call.busyReason !== "switching" ? "reconnecting" : figure.mood === "offline" ? "offline" : null;
  const awayLook = away ? offlineLook : null;
  // The creature follows the agent alone (unreachable), whatever the sign says (reconnecting goes first there): a link dropping
  // while it is unreachable never swaps its picture.
  const creatureAway = figure.mood === "offline" && offlineLook !== "today" ? offlineLook : null;
  // The wanted look: unreachable, the stage's poster stands in the creature's place (and says it); reconnecting, the sign.
  const wanted = creatureAway === "wanted";
  const signLook = awayLook === "wanted" ? (away === "offline" ? null : "sign") : awayLook === "today" ? null : awayLook;
  const figureLabel = t("stage.agentState", { title: state.call.title, state: moodText(state.call.mood, t) });
  const [voiceUp, setVoiceUp] = useState(false);
  const voice = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const { zone } = shell;
  const room = state.room;
  // What the pointer is on: inside an open card's hull it is on the card; else what is under it.
  const zoneAt = (event: ReactPointerEvent, under: "none" | "creature" | "card") => (shell.expanded && inHull(root.current, event) ? "card" : under);
  // Whether a voice card is out, for the stack to take room only then (the window is the creature's box at rest), and, where
  // the voice text opens below, how far it reaches (--voice-reach, from the creature's feet): the compact card goes just past
  // it while the window counts its whole room (call-card.css), so a card coming or going never moves the creature.
  // And where each piece sits across the column (avatarColumn): the creature where the window reaches no further past it on a side than
  // the room the app says there is, so the app never has to move the window in, and the creature with it; the voice text and the
  // compact card centred on it as far as the column allows. Laid out before paint, so no frame shows them elsewhere.
  const { flow, relayout } = shell;
  useLayoutEffect(() => {
    const node = voice.current, card = root.current;
    const figure = card?.querySelector<HTMLElement>(".avatar-figure"), compact = card?.querySelector<HTMLElement>(".avatar-compact");
    if (!card || !figure) return;
    const read = () => {
      const out = !!node?.querySelector(".vcap");
      setVoiceUp(out);
      card.style.setProperty("--voice-reach", out && node ? node.getBoundingClientRect().bottom - figure.getBoundingClientRect().bottom + "px" : "0px");
      // Where even the whole room is narrower than the text, the text wraps to it (--voice-max) before it is measured and placed.
      const limit = out ? voiceMax(figure.offsetWidth, room) : null;
      if (limit === null) card.style.removeProperty("--voice-max"); else card.style.setProperty("--voice-max", limit + "px");
      const pieces: Array<[HTMLElement, string]> = [];
      if (out && node) pieces.push([node, "--voice-x"]);
      // The compact card counts only while it is in the window's flow (folded, it is clipped inside the creature's box); with the
      // controls on the creature that slot holds only an open panel, and nothing while the panel opens beside the creature.
      if (compact && (onCreature ? flow && panelOpen && !besidePanel : flow)) pieces.push([compact, "--compact-x"]);
      const column = avatarColumn(widthOf(figure), pieces.map(([piece]) => widthOf(piece)), room);
      card.style.setProperty("--figure-x", column.figure + "px");
      pieces.forEach(([, name], i) => card.style.setProperty(name, column.pieces[i] + "px"));
      for (const name of ["--voice-x", "--compact-x"]) if (!pieces.some(([, piece]) => piece === name)) card.style.removeProperty(name);
      // The creature may have moved across a window that kept its size: the app is told where it is now.
      relayout();
    };
    read();
    const mutations = new MutationObserver(read), sizes = new ResizeObserver(read);
    if (node) mutations.observe(node, { childList: true, subtree: true });
    for (const piece of [node, figure, compact]) if (piece) sizes.observe(piece);
    return () => { mutations.disconnect(); sizes.disconnect(); };
  }, [captions, room?.left, room?.right, flow, relayout, look, onCreature, panelOpen, besidePanel]);
  // Tab reaching the card (it is there while folded) opens it; Escape, with focus in it or nowhere, folds it and blurs.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !shell.expanded) return;
      const active = document.activeElement;
      if (active && active !== document.body && !active.closest(".avatar-compact, .avatar-controls, .avatar-side")) return;
      event.preventDefault();
      // An open panel closes first, the controls staying out; the next Escape folds them.
      if (shell.panel) { shell.setPanel(null); return; }
      zone.fold();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shell.panel, shell.expanded, shell.setPanel, zone]);
  return (
    // A grid in one column: the creature, its voice text below it (above where the screen has no room below: open-side.ts), and under both
    // the compact card (call-card.css). The card is in the window's flow only while it shows, so the window holds what shows.
    <div ref={root} className="avatar-card" data-voice={voiceUp || undefined} data-away={away ?? undefined} data-away-look={awayLook ?? undefined} data-creature-away={creatureAway ?? undefined} onPointerLeave={(event) => zone.aim((event.relatedTarget as Element | null)?.closest?.(".floating-card") ? zoneAt(event, "none") : "none")}
      onPointerMove={(event) => { if (shell.expanded && event.pointerType === "mouse") zone.aim(zoneAt(event, "none") === "card" ? "card" : (event.target as Element).closest(".avatar-figure") ? "creature" : (event.target as Element).closest(".avatar-compact, .avatar-controls, .avatar-side") ? "card" : "none"); }}>
      <div ref={shell.body} className="avatar-figure" onPointerOver={(event) => zone.aim(zoneAt(event, "creature"))}>
        {wanted
          ? <span className="avatar-wanted" role="img" aria-label={figureLabel}>
            <WantedPoster seed={agent.spec.kind === "bicho" ? agent.spec.seed : agent.threadId ?? ""} language={state.call.language || "en"}
              words={{ title: t("stage.poster.title"), status: t("stage.poster.status"), fine: [t("stage.poster.fine1"), t("stage.poster.fine2"), t("stage.poster.fine3")] }} />
          </span>
          : <CardFigure state={state} size="stage" label={figureLabel} away={creatureAway} />}
        {/* You muted: the creature on nothing has no state line, so a mic crossed out at its feet says it, without dimming the creature
            (operator, 2026-11-08). A mark on the creature, never in the window's flow: the creature does not move for it. The compact
            card's mute button says it to assistive technology; this is for the eye. */}
        {!state.call.micEnabled && <span className="avatar-muted" data-at={mutedAt} aria-hidden="true"
          style={mutedAt === "tuck" && agent.threadId ? avatarTone(avatarColor(agent.spec)) as CSSProperties : undefined}><MicrophoneOffIcon size={14} /></span>}
        {away && signLook && <AwaySign away={away} look={signLook} size={size} t={t} />}
      </div>
      {/* Said politely as it changes: a live region that is always there (one that arrives already filled is often not read). */}
      <span className="sr-only" role="status">{away && awayLook && awayLook !== "today" ? (away === "offline" ? t("state.offline") : t("card.reconnecting")) : ""}</span>
      {/* The controls near the creature (lib/card-avatar.ts options): over its box, or (the pill) at its feet; focus in them holds
          the card open as in the compact card. */}
      {onCreature && <div className="avatar-controls-slot" onPointerOver={(event) => { if ((event.target as Element).closest("button")) zone.aim("card"); }}
        onFocus={(event) => { if (keyboardFocus(event.target as Element)) zone.focusWithin(true); }}
        onBlur={(event) => { if (!(event.relatedTarget as Element | null)?.closest?.(CARD_PARTS)) zone.focusWithin(false); }}>
        <AvatarControls look={look as D3Variant} display={display} size={size} state={state} shell={shell} away={away !== null && awayLook === "chip"} t={t} />
      </div>}
      {/* The captions: the room's lower third — its voice layer's own look (stage-voice.css) on the docked column, the room's cards in it. */}
      {captions && <div ref={voice} className="stage-voice docked-voice avatar-voice" data-look="lower-third" style={captionsType} onPointerOver={(event) => zone.aim(zoneAt(event, "none"))}>
        <DockedVoice look="lower-third" />
      </div>}
      <div className="avatar-compact" onPointerOver={(event) => { if ((event.target as Element).closest(".compact-card, .card-panel-card")) zone.aim("card"); }}
        onFocus={(event) => { if (keyboardFocus(event.target as Element)) zone.focusWithin(true); }}
        onBlur={(event) => { if (!(event.relatedTarget as Element | null)?.closest?.(CARD_PARTS)) zone.focusWithin(false); }}>
        {!onCreature && <TitleCard state={state} shell={shell} t={t} compact />}
        {panel && !besidePanel && <PanelCard state={state} shell={shell} t={t} />}
      </div>
      {/* The list (and devices, ⋯) beside the creature, in the window's flow while it is open (call-card.css "beside the creature"). */}
      {besidePanel && <div className="avatar-side" data-at={side} onPointerOver={(event) => { if ((event.target as Element).closest(".card-panel-card")) zone.aim("card"); }}
        onFocus={(event) => { if (keyboardFocus(event.target as Element)) zone.focusWithin(true); }}
        onBlur={(event) => { if (!(event.relatedTarget as Element | null)?.closest?.(CARD_PARTS)) zone.focusWithin(false); }}>
        <PanelCard state={state} shell={shell} t={t} />
      </div>}
    </div>
  );
}

/** What of the avatar holds the keyboard's focus in the card: its controls, its compact card and a panel beside it. */
const CARD_PARTS = ".avatar-controls, .avatar-compact, .avatar-side";
