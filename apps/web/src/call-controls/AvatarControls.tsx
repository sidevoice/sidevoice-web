/* The avatar format's controls drawn near the creature (an open decision, lib/card-avatar.ts: arc, pill, rails, orbit and the
 * orbit's iterations), in place of today's compact card under it. Every option has the call's controls, the module's IconButtons in
 * the dock's order — the conversations (switch), the microphone, captions, skip, hang up, ⋯ — and the orbit's iterations add × (hide
 * for this call) and, in D4, the second ones ⋯ blooms; each only lays them out and brings them out differently (call-card.css "The
 * avatar's controls near the creature"). They are in the page while folded (Tab reaches them, which opens the card), shown with the
 * card's `data-expanded`; what they open (the conversations, devices, ⋯) is the card's panel under the creature (CallCard.tsx
 * PanelCard). No tooltips on the card (operator, 2026-12-03, decided: over the creature they cover the neighbouring buttons and stay
 * behind as the pointer moves on): each control's name is its accessible name alone, in the card's own words (card.*, toolbar.*,
 * header.menu). A control that is on wears the dock's colours (IconButton `on`: the accent's soft fill while what it opens is open,
 * the muted red while muted), never the tonal's ochre (operator, 2026-12-04); captions say on and off by their icon alone, as the
 * dock's do. What the card does by itself (captions, a panel) waits out the click guard as the commands do (card-shell.tsx
 * `guarded`). */
import type { CSSProperties, ReactNode } from "react";
import { CaptionsIcon, CaptionsOffIcon, CloseIcon, ConversationsIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, MoreIcon, OpenAppIcon, SettingsIcon, SkipIcon,
  SpeakerIcon } from "@sidevoice/ui/icons";
import { Badge, Button, Card, IconButton, IconSwap, StatusDot, type IconButtonSize } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import { ConversationAvatar } from "../features/call/ConversationAvatar";
import { setCaptions, useCaptions } from "../state/captions";
import type { CardSize } from "../state/floating-card";
import { ORBIT_ITERATIONS, type CardAvatar, type OrbitIteration } from "../lib/card-avatar";
import type { ParticipantView } from "../state/room-types";
import { PANEL_PART, PANEL_TOGGLE, type CardShell } from "./card-shell";
import type { CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

type Look = Exclude<CardAvatar, "current">;
type Control = "conversations" | "mute" | "captions" | "skip" | "hangup" | "more";
/** The orbit's iterations' controls: the call's, ×, and the second ones D4's ⋯ blooms. */
type RingControl = Control | "close" | "devices" | "openApp" | "settings";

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

/** The orbit's iterations (lib/card-avatar.ts D2–D5): each control's angle on the ring round the creature, from its left to its
 *  right in the dock's order, × last. D2: one arc open over the head, 40° apart, the conversations at its start and × at its end.
 *  D3 and D5: the lower half, 36° apart, × at the right end (the conversations are over the head). D4: five, 35° apart, round the
 *  feet (160° to 20°); ⋯ blooms the second ones on the arc over the head, 35° apart, 40° clear of the ends. */
const RING: Record<OrbitIteration, Partial<Record<RingControl, number>>> = {
  "orbit-arc": { conversations: 210, mute: 170, captions: 130, skip: 90, more: 50, hangup: 10, close: -30 },
  "orbit-split": { mute: 180, captions: 144, skip: 108, more: 72, hangup: 36, close: 0 },
  "orbit-bloom": { conversations: 160, mute: 125, more: 90, hangup: 55, close: 20 },
  "orbit-strip": { mute: 180, captions: 144, skip: 108, more: 72, hangup: 36, close: 0 },
  // D3's variants: no ⋯. D3a: the controls' arc round the feet, × at its right end (the faces over the head). D3b: the call's four
  // round the feet, the card's three over the head. D3c: the call's four round the feet, the list's button and × at the ends of the
  // arc over the head (the faces between them).
  "orbit-split-faces": { mute: 170, captions: 130, skip: 90, hangup: 50, close: 10 },
  "orbit-split-card": { conversations: 225, settings: 270, close: 315, mute: 150, captions: 110, skip: 70, hangup: 30 },
  "orbit-split-mix": { conversations: 210, close: 330, mute: 150, captions: 110, skip: 70, hangup: 30 },
};
/** D3a and D3c's faces over the head: a row at the ring's height over the middle, its places this far apart (in the ring's radii),
 *  centred; how many creatures it shows (D3a: three, or two and the list's button at its end when some are not shown; D3c: two). */
const FACES_STEP = 0.65;
const FACES: Partial<Record<OrbitIteration, { shown: number; picker: boolean }>> = {
  "orbit-split-faces": { shown: 3, picker: true },
  "orbit-split-mix": { shown: 2, picker: false },
};
const BLOOM: Partial<Record<RingControl, number>> = { captions: 200, skip: 235, devices: 270, openApp: 305, settings: 340 };
/** D5's strip over the head: its slots across (in the ring's radii from the creature's middle: the list's button at the left end,
 *  the next three after it), at the ring's height over the middle. */
const STRIP_X = [-1, -1 / 3, 1 / 3, 1];
const STRIP_SHOWN = 3;
/** D5: the ones after the strip wait, unseen, at its right end (they grow in there as the strip slides on); the ones before it under
 *  the list's button (they slide in under it and fade). */
const STRIP_WAITING = 3;

const isIteration = (look: Look): look is OrbitIteration => (ORBIT_ITERATIONS as readonly string[]).includes(look);

/** While the call can't reach the agent in the offline look "chip" (lib/card-avatar.ts), the ring holds only what still does something —
 *  the conversations (go to one that answers), the microphone, hang up and × — round the status chip at the creature's feet. */
const AWAY_RING: Partial<Record<RingControl, number>> = { conversations: 205, mute: 160, hangup: 20, close: -25 };

export function AvatarControls({ look, size, state, shell, away = false, t }: { look: Look; size: CardSize; state: CallControlsState; shell: CardShell; away?: boolean; t: Translate }) {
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
  const iteration = isIteration(look) ? look : null;
  // Away (the chip look): the short ring, whatever the option.
  const ringTable = away ? AWAY_RING : iteration ? RING[iteration] : null;
  // D4: what ⋯ opens is the bloom on the ring (its second ones), not a panel under the creature; a press on one keeps it open.
  const bloom = iteration === "orbit-bloom";
  const bloomOpen = bloom && panel === "more";
  // D3a and D3c: the connected conversations' creatures over the head, to switch to.
  const faces = !away && iteration && FACES[iteration] ? facesFor(state, FACES[iteration]!) : null;
  // The conversations' button carries their count where some are not on the ring (D: past its arc; the iterations: every other one
  // but the strip's, the arc's neighbours and the faces).
  const hidden = away ? count - 1 : faces ? faces.hidden : iteration === "orbit-split" ? count - (2 * ORBIT_SIDE + 1) : iteration === "orbit-strip" ? count - (STRIP_SHOWN + 1) : count - 1;

  const controls: Record<RingControl, ReactNode> = {
    conversations: (
      <IconButton key="conversations" label={conversationsName} tooltip={false} size={button} shape="circle" variant={raised} on={panel === "conversations"}
        className={PANEL_TOGGLE} aria-expanded={panel === "conversations"} aria-haspopup="dialog"
        onClick={() => guarded(() => setPanel(panel === "conversations" ? null : "conversations"))}>
        <ConversationsIcon />
        {(iteration || away) && hidden > 0 && <Badge appearance="solid" tone="neutral" size="xs" count={count} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
        {/* Unread replies: the dot, at the foot corner where the count holds the top one. */}
        {unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" data-corner={(iteration || away) && hidden > 0 ? "foot" : undefined} />}
      </IconButton>
    ),
    // Muted: the dock's muted pair (the danger's soft fill, the muted red), not a red icon on white alone.
    mute: (
      <IconButton key="mute" label={muteLabel} tooltip={false} size={button} shape="circle" variant={raised} tone={muted ? "danger" : "neutral"} on={muted} aria-pressed={muted}
        aria-description={state.muteShortcut ? t("card.shortcut", { action: muteLabel, shortcut: state.muteShortcut }) : undefined} disabled={call.micDisabled} onClick={() => run({ command: "toggle-mute" })}>
        <IconSwap show={muted ? "off" : "on"} faces={{ on: <MicrophoneIcon />, off: <MicrophoneOffIcon /> }} />
        {/* A microphone that gives no sound though it is not muted: the dock's mark, its amber dot on the rim (the room's notices
            say the rest; the card has none). */}
        {call.micSilent && !muted && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
      </IconButton>
    ),
    // Captions: on and off in the same colours, the icon says which (struck through when off), as the dock's.
    captions: (
      <IconButton key="captions" label={captionsLabel} tooltip={false} size={button} shape="circle" variant={raised} aria-pressed={captions}
        onClick={() => guarded(() => setCaptions(!captions))}>
        <IconSwap show={captions ? "on" : "off"} faces={{ on: <CaptionsIcon />, off: <CaptionsOffIcon /> }} />
      </IconButton>
    ),
    skip: (
      <IconButton key="skip" label={t("card.skip")} tooltip={false} size={button} shape="circle" variant={raised} disabled={!call.canSkip}
        onClick={() => run({ command: "skip-reply" })}>
        <SkipIcon />
      </IconButton>
    ),
    hangup: (
      <IconButton key="hangup" label={t("card.hangUp")} tooltip={false} size={button} shape="circle" variant="danger" onClick={() => run({ command: "hang-up" })}>
        <HangupIcon />
      </IconButton>
    ),
    more: (
      <IconButton key="more" label={t("header.menu")} tooltip={false} size={button} shape="circle" variant={raised} on={moreOpen}
        className={PANEL_TOGGLE} aria-expanded={moreOpen} onClick={() => guarded(() => setPanel(moreOpen ? null : "more"))}>
        <MoreIcon />
      </IconButton>
    ),
    close: (
      <IconButton key="close" label={t("card.hide")} tooltip={false} size={button} shape="circle" variant={raised} onClick={() => run({ command: "hide" })}>
        <CloseIcon />
      </IconButton>
    ),
    devices: (
      <IconButton key="devices" label={t("card.devices")} tooltip={false} size={button} shape="circle" variant={raised} disabled={!call.devices}
        className={PANEL_TOGGLE} onClick={() => guarded(() => setPanel("devices"))}>
        <SpeakerIcon />
      </IconButton>
    ),
    openApp: (
      <IconButton key="openApp" label={t("card.openApp")} tooltip={false} size={button} shape="circle" variant={raised} onClick={() => { setPanel(null); run({ command: "open-app" }); }}>
        <OpenAppIcon />
      </IconButton>
    ),
    settings: (
      <IconButton key="settings" label={t("card.settings")} tooltip={false} size={button} shape="circle" variant={raised} onClick={() => { setPanel(null); run({ command: "open-settings" }); }}>
        <SettingsIcon />
      </IconButton>
    ),
  };

  /** A control in its place: the custom properties its option's rules read (an angle, a side and row, a delay out). */
  const at = (control: RingControl, style: Record<string, string | number>, extra?: Record<string, string | boolean | undefined>) => (
    <span key={control} className="avatar-control" data-control={control} style={style as CSSProperties} {...extra}>{controls[control]}</span>
  );
  // Out from the middle: the controls nearest the creature's middle come first, 30ms apart.
  const delay = (index: number, of: number) => `${Math.round(Math.abs(index - (of - 1) / 2) * 30)}ms`;
  const order = Object.keys(ARC) as Control[];
  const low = Object.keys(ORBIT_LOW) as Array<keyof typeof ORBIT_LOW>;
  const ring = ringTable ? (Object.entries(ringTable) as Array<[RingControl, number]>) : [];

  return (
    <div className="avatar-controls" data-look={look} data-ring={ringTable ? "" : undefined} data-away={away || undefined} data-bloom={bloomOpen || undefined} role="group" aria-label={t("card.controls")}>
      {away && ring.map(([control, angle], index) => at(control, { "--a": angle + "deg", "--d": delay(index, ring.length) }))}
      {!away && look === "arc" && order.map((control, index) => at(control, { "--a": ARC[control] + "deg", "--d": delay(index, order.length) }))}
      {/* The pill's tray is the module's raised surface (Card): its paint is the module's, the card's sheet only places it. */}
      {!away && look === "pill" && <Card padded={false} className="avatar-pill">
        {order.map((control, index) => at(control, { "--d": delay(index, order.length) }))}
      </Card>}
      {!away && look === "rails" && (["start", "end"] as const).map((side) => (
        <span key={side} className="avatar-rail" data-side={side}>
          {order.filter((control) => RAILS[control][0] === side).sort((a, b) => RAILS[a][1] - RAILS[b][1])
            .map((control) => at(control, { "--d": RAILS[control][1] * 35 + "ms" }))}
        </span>
      ))}
      {!away && look === "orbit" && <>
        <Orbit state={state} shell={shell} size={size} t={t} />
        {low.map((control, index) => at(control, { "--a": ORBIT_LOW[control] + "deg", "--d": delay(index, low.length) }))}
      </>}
      {!away && iteration && <>
        {iteration === "orbit-split" && <TurningArc state={state} shell={shell} size={size} picker={controls.conversations} t={t} />}
        {iteration === "orbit-strip" && <Strip state={state} shell={shell} size={size} picker={controls.conversations} t={t} />}
        {/* The ring's own list's button first (D3c: at the left end of the arc over the head, before the faces, as the eye meets it). */}
        {ring.map(([control, angle], index) => control === "conversations" && at(control, { "--a": angle + "deg", "--d": delay(index, ring.length) }))}
        {faces && <Faces faces={faces} shell={shell} size={size} picker={iteration === "orbit-split-faces" && faces.picker ? controls.conversations : null} t={t} />}
        {ring.map(([control, angle], index) => control !== "conversations" && at(control, { "--a": angle + "deg", "--d": delay(index, ring.length) }))}
        {/* D4's bloom: the second ones on the arc over the head, out only while ⋯ is open; a part of what ⋯ opens (a press on one
            keeps it open). Hidden from the keyboard and assistive technology while closed. */}
        {bloom && <span className={"avatar-bloom " + PANEL_PART} role="group" aria-label={t("header.menu")} aria-hidden={!bloomOpen || undefined}>
          {(Object.entries(BLOOM) as Array<[RingControl, number]>).map(([control, angle], index) => (
            <span key={control} className="avatar-control" data-control={control} data-bloom-item="" inert={!bloomOpen || undefined}
              style={{ "--a": angle + "deg", "--d": index * 30 + "ms" } as CSSProperties}>{controls[control]}</span>
          ))}
        </span>}
      </>}
    </div>
  );
}

/** A row's place round the orbit from the call's (`current`): 0 at the top, ±1 either side, wrapping round the list. */
export function orbitOffset(index: number, current: number, n: number): number {
  const k = (((index - current) % n) + n) % n;
  return k > n / 2 ? k - n : k;
}

/** The call's row in the list: the call's conversation, else the selected one, else the first. */
function callIndex(state: CallControlsState): number {
  const rows = state.call.participants;
  const byCall = rows.findIndex((row) => row.threadId === state.call.conversation);
  return byCall >= 0 ? byCall : Math.max(0, rows.findIndex((row) => row.selected));
}

/** A neighbour on the ring or the strip: its creature, switching the call to it. One that can't be chosen is shown, dimmed; one
 *  waiting unseen (`away`) is out of reach and hidden from assistive technology. */
function Neighbour({ row, away, size, shell }: { row: ParticipantView; away: boolean; size: CardSize; shell: CardShell }) {
  const unusable = row.switching || !row.available || row.reach === "offline";
  return (
    <IconButton label={row.title} tooltip={false} size={BUTTON[size]} shape="circle" variant="ghost" disabled={unusable || away} tabIndex={away ? -1 : undefined}
      onClick={() => { shell.setPanel(null); shell.run({ command: "select-participant", threadId: row.threadId }); }}>
      <ConversationAvatar row={row} />
    </IconButton>
  );
}

/** The orbit's upper arc: the call's conversation at the top and its neighbours in the list either side; picking a neighbour asks
 *  the call to go there, and the ring turns as it does (each glides along the arc to its new place; the one leaving fades past the
 *  arc's end as the next comes in at the other). The call's own, at the top, opens the whole list, its count on it when some are
 *  past the arc (12, 30…). One that can't be chosen is shown, dimmed. Only the arc and the two places past its ends are drawn. */
function Orbit({ state, shell, size, t }: { state: CallControlsState; shell: CardShell; size: CardSize; t: Translate }) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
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
        return (
          <span key={row.threadId} className="avatar-control avatar-orbit-item" data-chosen={k === 0 || undefined} data-away={away || undefined}
            aria-hidden={away || undefined} style={{ "--a": 270 + k * ORBIT_STEP + "deg", "--d": Math.abs(k) * 35 + "ms" } as CSSProperties}>
            {k === 0
              // The call's own, at the top: the whole list (every conversation, the ones past the arc too).
              ? <IconButton label={listName} tooltip={false} size={BUTTON[size]} shape="circle" variant="secondary" on={open} className={PANEL_TOGGLE} aria-current
                aria-expanded={open} aria-haspopup="dialog" onClick={() => shell.guarded(() => shell.setPanel(open ? null : "conversations"))}>
                <ConversationAvatar row={row} />
                {past > 0 && <Badge appearance="solid" tone="neutral" size="xs" count={n} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
                {past <= 0 && unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" />}
              </IconButton>
              : <Neighbour row={row} away={away} size={size} shell={shell} />}
          </span>
        );
      })}
    </span>
  );
}

/** D3's arc over the head: the conversations' button (the whole list) at the top and the call's neighbours either side, 40° apart.
 *  The call's own is the creature itself, so it waits under the button, unseen; picking a neighbour turns the ring as D's does —
 *  the one chosen glides in under the button and fades, the call it leaves comes out from under it on the other side, the next one
 *  in comes from just past the arc's end. */
function TurningArc({ state, shell, size, picker, t }: { state: CallControlsState; shell: CardShell; size: CardSize; picker: ReactNode; t: Translate }) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
  return (
    <span className="avatar-orbit" role="group" aria-label={t("card.conversations")}>
      {/* The list's button first (Tab meets it first, as the eye does); over what waits under it by its z-index (data-top). */}
      <span key="picker" className="avatar-control" data-control="conversations" data-top="" style={{ "--a": "270deg", "--d": "0ms" } as CSSProperties}>{picker}</span>
      {rows.map((row, index) => {
        const k = orbitOffset(index, current, n);
        if (Math.abs(k) > ORBIT_SIDE + 1) return null;
        const away = k === 0 || Math.abs(k) > ORBIT_SIDE;
        return (
          <span key={row.threadId} className="avatar-control avatar-orbit-item" data-away={away || undefined} aria-hidden={away || undefined}
            style={{ "--a": 270 + k * ORBIT_STEP + "deg", "--d": Math.abs(k) * 35 + "ms" } as CSSProperties}>
            <Neighbour row={row} away={away} size={size} shell={shell} />
          </span>
        );
      })}
    </span>
  );
}

/** A row's place on D5's strip from the call's: 1–3 on it (the next three in the list), 4–6 waiting unseen at its right end, the
 *  three before the call waiting under the list's button (-1 to -3, and the call's own, 0); null for one not drawn. Wrapping round
 *  the list; with few, the ones after the call come first. */
export function stripSlot(index: number, current: number, n: number): number | null {
  const k = (((index - current) % n) + n) % n;
  if (k <= STRIP_SHOWN + STRIP_WAITING) return k;
  if (n - k <= STRIP_WAITING) return k - n;
  return null;
}

/** D5's strip over the head: the conversations' button at its left end, then the next three in the list; picking one slides the strip
 *  on (the ones before it go in under the button and fade, the next ones grow in at the right end). */
function Strip({ state, shell, size, picker, t }: { state: CallControlsState; shell: CardShell; size: CardSize; picker: ReactNode; t: Translate }) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
  return (
    <span className="avatar-strip" role="group" aria-label={t("card.conversations")}>
      <span key="picker" className="avatar-control" data-control="conversations" data-place="xy" data-top="" style={{ "--x": STRIP_X[0], "--y": -1, "--d": "0ms" } as CSSProperties}>{picker}</span>
      {rows.map((row, index) => {
        const slot = stripSlot(index, current, n);
        if (slot === null) return null;
        const away = slot < 1 || slot > STRIP_SHOWN;
        const x = STRIP_X[Math.max(0, Math.min(STRIP_SHOWN, slot))];
        return (
          <span key={row.threadId} className="avatar-control avatar-strip-item" data-place="xy" data-away={away || undefined} aria-hidden={away || undefined}
            style={{ "--x": x, "--y": -1, "--d": Math.max(0, slot) * 30 + "ms" } as CSSProperties}>
            <Neighbour row={row} away={away} size={size} shell={shell} />
          </span>
        );
      })}
    </span>
  );
}

/** D3a and D3c's faces: the conversations after the call's (round the list) whose agents are connected, the first `shown` of them;
 *  with `picker`, where some conversation is not shown (more connected ones, or one that is not connected), one fewer and the list's
 *  button at the row's end. The call's own is kept, unseen, at the row's middle: picking a face, it glides there and fades into the
 *  creature, and the call it leaves comes out of it into the row. */
export function facesFor(state: CallControlsState, { shown, picker }: { shown: number; picker: boolean }) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
  const others = rows.map((_, step) => rows[(current + 1 + step) % n]).slice(0, Math.max(0, n - 1));
  // Connected: listed available and reachable. (A switch on the way marks every row: they stay, disabled, rather than leave the row.)
  const connected = others.filter((row) => row.available && row.reach !== "offline");
  const withPicker = picker && (connected.length > shown || others.length > connected.length);
  const faces = connected.slice(0, withPicker ? shown - 1 : shown);
  return { call: n ? rows[current] : null, faces, picker: withPicker, hidden: others.length - faces.length };
}

function Faces({ faces, shell, size, picker, t }: { faces: ReturnType<typeof facesFor>; shell: CardShell; size: CardSize; picker: ReactNode; t: Translate }) {
  const places = faces.faces.length + (picker ? 1 : 0);
  if (!places) return null;
  const x = (slot: number) => (slot - (places - 1) / 2) * FACES_STEP;
  // One keyed list, the faces and the call's own (at the row's middle, unseen): a face picked glides there and fades into the
  // creature, the call it leaves comes out of it into the row — the same element each, so it moves rather than appears.
  const items = [...faces.faces.map((row, slot) => ({ row, slot, away: false })), ...(faces.call ? [{ row: faces.call, slot: -1, away: true }] : [])];
  return (
    <span className="avatar-strip" role="group" aria-label={t("card.conversations")}>
      {items.map(({ row, slot, away }) => (
        <span key={row.threadId} className="avatar-control avatar-strip-item" data-place="xy" data-away={away || undefined} aria-hidden={away || undefined}
          style={{ "--x": away ? 0 : x(slot), "--y": -1, "--d": Math.max(0, slot) * 30 + "ms" } as CSSProperties}>
          <Neighbour row={row} away={away} size={size} shell={shell} />
        </span>
      ))}
      {picker && <span key="picker" className="avatar-control" data-control="conversations" data-place="xy" style={{ "--x": x(places - 1), "--y": -1, "--d": (places - 1) * 30 + "ms" } as CSSProperties}>{picker}</span>}
    </span>
  );
}

/** ⋯'s panel: the microphone and speaker (the devices panel), open Sidevoice, the card's settings, hide for this call — what
 *  today's compact card keeps in its corner and by its microphone (hide only where × is not on the ring already: `hide`). Plain
 *  rows (ghost, neutral: words alone, the Button's rule). */
export function MorePanel({ state, shell, hide = true, t }: { state: CallControlsState; shell: CardShell; hide?: boolean; t: Translate }) {
  return (
    <div className="card-panel avatar-more" role="group" aria-label={t("header.menu")}>
      <Button variant="ghost" tone="neutral" size="sm" disabled={!state.call.devices} onClick={() => shell.setPanel("devices")}>{t("card.devices")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "open-app" })}>{t("card.openApp")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "open-settings" })}>{t("card.settings")}</Button>
      {hide && <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "hide" })}>{t("card.hide")}</Button>}
    </div>
  );
}

/** Whether `look` draws × on the ring itself (the orbit's iterations), so ⋯'s panel leaves hide out; and whether what ⋯ opens is the
 *  ring's bloom (D4) rather than a panel under the creature. */
export const ringHasClose = (look: CardAvatar) => (ORBIT_ITERATIONS as readonly string[]).includes(look);
export const moreBlooms = (look: CardAvatar) => look === "orbit-bloom";
