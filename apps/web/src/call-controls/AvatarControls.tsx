/* The avatar format's controls drawn on a ring round the creature (an open decision, lib/card-avatar.ts: the D3 family), in place of
 * today's compact card under it. Every variant has the call's controls on the module's IconButtons — the conversations' list, the
 * microphone, captions, skip, hang up — and × (hide for this call) and "back to the call" (open Sidevoice's window on the call:
 * operator, 2026-12-04, important); D3 keeps ⋯ (devices, the card's settings), D3b has the card's settings on the ring. How the
 * conversations show over the creature's head is an open decision of its own (lib/card-avatar.ts `card-conversations`): as the
 * variant draws them, or one of the displays, which then has the row over the head to itself.
 *
 * They are in the page while folded (Tab reaches them, which opens the card), shown with the card's `data-expanded`; what they open
 * (the conversations, devices, ⋯) is the card's panel (CallCard.tsx PanelCard). No tooltips on the card (operator, 2026-12-03,
 * decided): each control's name is its accessible name alone, in the card's own words (card.*, toolbar.*, header.menu). A control
 * that is on wears the dock's colours (IconButton `on`), never the tonal's ochre (operator, 2026-12-04); captions say on and off by
 * their icon alone, as the dock's do. What the card does by itself (captions, a panel) waits out the click guard as the commands do
 * (card-shell.tsx `guarded`). */
import type { CSSProperties, ReactNode } from "react";
import { CaptionsIcon, CaptionsOffIcon, CloseIcon, ConversationsIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, MoreIcon, OpenAppIcon, SettingsIcon,
  SkipIcon } from "@sidevoice/ui/icons";
import { Badge, Button, IconButton, IconSwap, StatusDot, type IconButtonSize } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import { ConversationAvatar } from "../features/call/ConversationAvatar";
import { setCaptions, useCaptions } from "../state/captions";
import type { CardSize } from "../state/floating-card";
import type { CardConversations, D3Variant } from "../lib/card-avatar";
import type { ParticipantView } from "../state/room-types";
import { PANEL_TOGGLE, type CardShell } from "./card-shell";
import type { CallControlsState } from "./host";
import type { Translate } from "../i18n/translator";

type RingControl = "conversations" | "mute" | "captions" | "skip" | "hangup" | "more" | "close" | "openApp" | "settings";
/** How the conversations show over the head (lib/card-avatar.ts), each variant's own resolved. */
type Display = Exclude<CardConversations, "variant"> | "turning";

/** The buttons' size at each of the card's sizes: 24px on the smallest creature (the project's least target), 32px, 40px. */
const BUTTON: Record<CardSize, IconButtonSize> = { s: "xs", m: "sm", l: "md" };

/** Each control's angle on the ring round the creature (degrees, 0 at its right, 90 under it, 270 over its head), as each variant
 *  draws it with its own conversations. Every pair of neighbours is 34° or more apart: their buttons never touch at any size (the
 *  ring's radius is the creature's box less a button, so a gap of 34° is a button and a little more at S, M and L).
 *  D3: the turning arc over the head (270 ± 36), back to the call and × at its ends, the call's controls and ⋯ under it.
 *  D3a: the faces' row over the head, back to the call at its left; the call's controls round the feet, × at their right end.
 *  D3b: the list's button, back to the call, the card's settings and × over the head; the call's four round the feet.
 *  D3c: the list's button and × at the ends of the arc over the head (the two faces between), back to the call at the left. */
const OWN: Record<D3Variant, Partial<Record<RingControl, number>>> = {
  "orbit-split": { openApp: 198, close: 342, mute: 160, captions: 125, skip: 90, more: 55, hangup: 20 },
  "orbit-split-faces": { openApp: 205, mute: 170, captions: 130, skip: 90, hangup: 50, close: 10 },
  "orbit-split-card": { conversations: 210, openApp: 250, settings: 290, close: 330, mute: 150, captions: 110, skip: 70, hangup: 30 },
  "orbit-split-mix": { conversations: 215, close: 325, openApp: 180, mute: 140, captions: 105, skip: 70, hangup: 35 },
};
/** Each variant's own conversations (lib/card-avatar.ts). */
const OWN_DISPLAY: Record<D3Variant, Display> = { "orbit-split": "turning", "orbit-split-faces": "faces", "orbit-split-card": "list", "orbit-split-mix": "mix" };
/** With a display picked apart from the variant, the row over the head is the conversations' alone: back to the call and × on the
 *  ring's upper flanks, the rest of the variant's controls spread round the feet (170° to 10°), in the dock's order. */
const FLANKS: Partial<Record<RingControl, number>> = { openApp: 205, close: 335 };
const FEET_ORDER: RingControl[] = ["mute", "captions", "skip", "more", "hangup", "settings"];
function zoned(look: D3Variant): Partial<Record<RingControl, number>> {
  const feet = FEET_ORDER.filter((control) => control in OWN[look]);
  const step = feet.length > 1 ? 160 / (feet.length - 1) : 0;
  return { ...FLANKS, ...Object.fromEntries(feet.map((control, index) => [control, Math.round(170 - index * step)])) };
}
/** While the call can't reach the agent in the offline look "chip" (lib/card-avatar.ts), the ring holds only what still does
 *  something — the conversations (go to one that answers), back to the call, the microphone, hang up and × — round the status chip. */
const AWAY_RING: Partial<Record<RingControl, number>> = { conversations: 205, openApp: 250, mute: 160, hangup: 20, close: -25 };

/** D3's turning arc over the head: the list's button at the top, the call's neighbours either side, this far apart. */
const ORBIT_SIDE = 1;
const ORBIT_STEP = 36;
/** The row over the head (the faces, the list's button, the stack): its places this far apart, in the ring's radii, at the ring's
 *  height over the middle; at most three (D3c's own two faces, between its list's button and × on the ring, half a place either side). */
const ROW_STEP = 0.65;

export function AvatarControls({ look, display: picked = "variant", size, state, shell, away = false, t }: { look: D3Variant; display?: CardConversations; size: CardSize;
  state: CallControlsState; shell: CardShell; away?: boolean; t: Translate }) {
  const call = state.call;
  const captions = useCaptions();
  const muted = !call.micEnabled;
  const button = BUTTON[size];
  const { panel, setPanel, run, guarded } = shell;
  const display: Display = picked === "variant" ? OWN_DISPLAY[look] : picked;
  const own = picked === "variant" || picked === OWN_DISPLAY[look];
  // Away (the chip look): the short ring, whatever the variant. Else the variant's own places, or the row over the head left to the
  // display picked.
  const ringTable = away ? AWAY_RING : own ? OWN[look] : zoned(look);
  const count = call.participants.length;
  const unread = call.participants.filter((row) => hasUnread(row, null)).length;
  const listName = unread ? t("card.conversationsCountUnread", { n: count, unread }) : t("card.conversationsCount", { n: count });
  const listOpen = panel === "conversations";
  const toggleList = () => guarded(() => setPanel(listOpen ? null : "conversations"));
  const muteLabel = muted ? t("card.unmute") : t("card.mute");
  const captionsLabel = t(captions ? "toolbar.captionsHide" : "toolbar.captionsShow");
  const moreOpen = panel === "more" || panel === "devices";
  // The connected conversations to switch to, where the display shows them (D3c's own: two, no list's button among them).
  const shown = display === "faces" ? { shown: 3, picker: true } : display === "mix" ? { shown: 2, picker: false } : display === "expand" ? { shown: 2, picker: false }
    : display === "stack" ? { shown: 3, picker: false } : null;
  const faces = !away && shown ? facesFor(state, shown) : null;
  // The list's button carries the count where some conversations are not on the ring: past the arc's neighbours, past the faces.
  const hidden = away ? count - 1 : display === "turning" ? count - (2 * ORBIT_SIDE + 1) : faces && display !== "stack" && display !== "expand" ? faces.hidden : count - 1;

  /** The list's button: the whole list, its count where some are not shown, the unread dot at its foot corner then. */
  const picker = (
    <IconButton key="conversations" label={listName} tooltip={false} size={button} shape="circle" variant="secondary" on={listOpen}
      className={PANEL_TOGGLE} aria-expanded={listOpen} aria-haspopup="dialog" onClick={toggleList}>
      <ConversationsIcon />
      {hidden > 0 && <Badge appearance="solid" tone="neutral" size="xs" count={count} max={99} ring tooltip={false} aria-hidden="true" className="avatar-orbit-count" />}
      {unread > 0 && <StatusDot kind="attention" size="xs" className="avatar-control-dot" data-corner={hidden > 0 ? "foot" : undefined} />}
    </IconButton>
  );
  const controls: Record<RingControl, ReactNode> = {
    conversations: picker,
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
    more: (
      <IconButton key="more" label={t("header.menu")} tooltip={false} size={button} shape="circle" variant="secondary" on={moreOpen}
        className={PANEL_TOGGLE} aria-expanded={moreOpen} onClick={() => guarded(() => setPanel(moreOpen ? null : "more"))}>
        <MoreIcon />
      </IconButton>
    ),
    close: (
      <IconButton key="close" label={t("card.hide")} tooltip={false} size={button} shape="circle" variant="secondary" onClick={() => run({ command: "hide" })}>
        <CloseIcon />
      </IconButton>
    ),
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
  };

  /** A control in its place on the ring: the custom properties its rules read (its angle, a delay out). */
  const at = (control: RingControl, style: Record<string, string | number>) => (
    <span key={control} className="avatar-control" data-control={control} style={style as CSSProperties}>{controls[control]}</span>
  );
  // Out from the middle: the controls nearest the creature's middle come first, 30ms apart.
  const delay = (index: number, of: number) => `${Math.round(Math.abs(index - (of - 1) / 2) * 30)}ms`;
  // (The list's button is on the ring itself only where the table puts it: D3b's and D3c's own, and the short ring.)
  const ring = Object.entries(ringTable) as Array<[RingControl, number]>;
  const place = (entries: Array<[RingControl, number]>) => entries.map(([control, angle], index) => at(control, { "--a": angle + "deg", "--d": delay(index, entries.length) }));
  const listOnRing = ring.filter(([control]) => control === "conversations");
  const rest = ring.filter(([control]) => control !== "conversations");

  return (
    <div className="avatar-controls" data-look={look} data-display={away ? undefined : display} data-ring="" data-away={away || undefined} role="group" aria-label={t("card.controls")}>
      {/* The conversations first (Tab meets them first, as the eye does over the head). */}
      {listOnRing.length > 0 && place(listOnRing)}
      {!away && display === "turning" && <TurningArc state={state} shell={shell} size={size} picker={picker} t={t} />}
      {!away && display === "list" && !own && <Row items={[{ kind: "picker" }]} shell={shell} size={size} picker={picker} t={t} />}
      {!away && faces && (display === "faces" || display === "mix") && (
        <Row items={rowItems(faces, display, own && look === "orbit-split-mix")} call={faces.call} shell={shell} size={size} picker={picker} t={t} />
      )}
      {!away && faces && display === "stack" && <Stack faces={faces} label={listName} open={listOpen} unread={unread > 0} count={count} size={size} onToggle={toggleList} t={t} />}
      {!away && faces && display === "expand" && <Expand faces={faces} shell={shell} size={size} picker={picker} t={t} />}
      {place(rest)}
    </div>
  );
}

/** A row's place round the turning arc from the call's (`current`): 0 at the top, ±1 either side, wrapping round the list. */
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

/** A neighbour on the arc or the row: its creature, switching the call to it. One that can't be chosen is shown, dimmed; one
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

/** D3's arc over the head: the conversations' button (the whole list) at the top and the call's neighbours either side. The call's
 *  own is the creature itself, so it waits under the button, unseen; picking a neighbour turns the ring — the one chosen glides in
 *  under the button and fades, the call it leaves comes out from under it on the other side, the next one in comes from just past
 *  the arc's end. */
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

/** The conversations after the call's (round the list) whose agents are connected, the first `shown` of them; with `picker`, one
 *  fewer and the list's button at the row's end, always (operator, 2026-12-04: the conversations' list always on the ring). The call's
 *  own is kept, unseen, at the row's middle: picking a face, it glides there and fades into the creature, and the call it leaves comes
 *  out of it into the row. */
export function facesFor(state: CallControlsState, { shown, picker }: { shown: number; picker: boolean }) {
  const rows = state.call.participants;
  const n = rows.length;
  const current = callIndex(state);
  const others = rows.map((_, step) => rows[(current + 1 + step) % n]).slice(0, Math.max(0, n - 1));
  // Connected: listed available and reachable. (A switch on the way marks every row: they stay, disabled, rather than leave the row.)
  const connected = others.filter((row) => row.available && row.reach !== "offline");
  const faces = connected.slice(0, picker ? shown - 1 : shown);
  return { call: n ? rows[current] : null, faces, picker, hidden: others.length - faces.length };
}
type Faces = ReturnType<typeof facesFor>;
type RowItem = { kind: "picker" } | { kind: "face"; row: ParticipantView };

/** The row's places in order: faces, and the list's button at the end where it is one of them (faces); mix: the list's button first,
 *  then the faces (D3c's own: the faces alone, its list's button on the ring). */
function rowItems(faces: Faces, display: "faces" | "mix", ownMix: boolean): RowItem[] {
  const shown: RowItem[] = faces.faces.map((row) => ({ kind: "face", row }));
  if (display === "mix") return ownMix ? shown : [{ kind: "picker" }, ...shown];
  return faces.picker ? [...shown, { kind: "picker" }] : shown;
}

/** A row over the head, centred: the faces and the list's button where it is one of them. The call's own waits, unseen, at the
 *  row's middle: a face picked is the same element gliding there and fading into the creature, the call it leaves the same element
 *  coming out of it into the row. */
function Row({ items, call = null, shell, size, picker, t }: { items: RowItem[]; call?: ParticipantView | null; shell: CardShell; size: CardSize;
  picker: ReactNode; t: Translate }) {
  if (!items.length) return null;
  const x = (slot: number) => (slot - (items.length - 1) / 2) * ROW_STEP;
  const faces = items.flatMap((item, slot) => item.kind === "face" ? [{ row: item.row, slot, away: false }] : []);
  const keyed = [...faces, ...(call ? [{ row: call, slot: -1, away: true }] : [])];
  const pickerAt = items.findIndex((item) => item.kind === "picker");
  return (
    <span className="avatar-strip" role="group" aria-label={t("card.conversations")}>
      {pickerAt === 0 && <span key="picker" className="avatar-control" data-control="conversations" data-place="xy" style={{ "--x": x(0), "--y": -1, "--d": "0ms" } as CSSProperties}>{picker}</span>}
      {keyed.map(({ row, slot, away }) => (
        <span key={row.threadId} className="avatar-control avatar-strip-item" data-place="xy" data-away={away || undefined} aria-hidden={away || undefined}
          style={{ "--x": away ? 0 : x(slot), "--y": -1, "--d": Math.max(0, slot) * 30 + "ms" } as CSSProperties}>
          <Neighbour row={row} away={away} size={size} shell={shell} />
        </span>
      ))}
      {pickerAt > 0 && <span key="picker" className="avatar-control" data-control="conversations" data-place="xy" style={{ "--x": x(pickerAt), "--y": -1, "--d": pickerAt * 30 + "ms" } as CSSProperties}>{picker}</span>}
    </span>
  );
}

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

/** Expand: the list's button alone at rest; the pointer on it, or the keyboard's focus among them, fans the next two connected
 *  creatures out of it either side, each switching the call; they fold back into it as the pointer leaves (call-card.css). */
function Expand({ faces, shell, size, picker, t }: { faces: Faces; shell: CardShell; size: CardSize; picker: ReactNode; t: Translate }) {
  const sides = [-ROW_STEP, ROW_STEP];
  return (
    <span className="avatar-strip avatar-expand" role="group" aria-label={t("card.conversations")}>
      {faces.faces.map((row, index) => (
        <span key={row.threadId} className="avatar-control avatar-strip-item avatar-expand-item" data-place="xy"
          style={{ "--x": 0, "--fan-x": sides[index] ?? 0, "--y": -1, "--d": "0ms" } as CSSProperties}>
          <Neighbour row={row} away={false} size={size} shell={shell} />
        </span>
      ))}
      <span key="picker" className="avatar-control" data-control="conversations" data-place="xy" data-top="" style={{ "--x": 0, "--y": -1, "--d": "0ms" } as CSSProperties}>{picker}</span>
    </span>
  );
}

/** ⋯'s panel (D3): the microphone and speaker (the devices panel) and the card's settings — back to the call and × are on the ring.
 *  Plain rows (ghost, neutral: words alone, the Button's rule). */
export function MorePanel({ state, shell, t }: { state: CallControlsState; shell: CardShell; t: Translate }) {
  return (
    <div className="card-panel avatar-more" role="group" aria-label={t("header.menu")}>
      <Button variant="ghost" tone="neutral" size="sm" disabled={!state.call.devices} onClick={() => shell.setPanel("devices")}>{t("card.devices")}</Button>
      <Button variant="ghost" tone="neutral" size="sm" onClick={() => shell.run({ command: "open-settings" })}>{t("card.settings")}</Button>
    </div>
  );
}
