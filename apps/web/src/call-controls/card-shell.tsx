/* The desktop card's plumbing with its host (CallCard.tsx lays the card out around it): the host's state, the pointer's
 * nearness, the click guard, the drag, the window's size, and the two panels — the conversation picker and the
 * devices. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { keyboardFocus } from "@sidevoice/ui";
import { AgentLogo, ChevronIcon, MachinesIcon, MicrophoneIcon, SpeakerIcon, StateGlyph } from "@sidevoice/ui/icons";
import { ConversationRows } from "../features/room/ConversationRows";
import { StatusDot, Text } from "@sidevoice/ui/primitives";
import { hasUnread } from "../features/call/conversation-state";
import type { ParticipantView } from "../state/room-types";
import type { AudioDeviceOption, CallCommand, CallControlsHost, CallControlsState, CallSnapshot } from "./host";
import type { Translate } from "../i18n/translator";

/** Space around the card inside its window, for its shadow. */
export const CARD_MARGIN = 12;
/** Before the controls show on hover, and before they hide once the pointer leaves. */
export const SHOW_DELAY_MS = 120;
export const HIDE_DELAY_MS = 500;
/** A panel left open closes this long after the pointer leaves. */
export const PANEL_CLOSE_MS = 2500;
/** Right after the card changes size (the app may move its window under the pointer), and right after it appears, its buttons ignore clicks. */
export const CLICK_GUARD_MS = 350;
/** More than this many pixels between pressing and releasing is a drag, not a click. */
export const DRAG_THRESHOLD_PX = 4;
/** Your wave: the microphone's level, sampled this often, the last five samples. */
export const WAVE_SAMPLE_MS = 100;
const WAVE_BARS = 5;

/** The open panel: the conversations, or the devices (the title card). */
export type Panel = "conversations" | "devices" | null;
/** The class of a control that opens a panel and closes it again: a press on one never closes the panel first (onPointerDown). */
export const PANEL_TOGGLE = "card-panel-toggle";
/** What opens each panel. */
const OPENER = { conversations: ".card-conversations-button, [data-control=conversations] button", devices: `.${PANEL_TOGGLE}` };
/** Where the focus goes when what had it is gone or turned off: the microphone, else hanging up. On the dock and on the avatar's ring. */
const HOLDS_FOCUS = ["#mute, [data-control=mute] button", "#connect, [data-control=hangup] button"];

/** The latest state the app sent, null until the first. */
export function useHostState(host: CallControlsHost): CallControlsState | null {
  const [state, setState] = useState<CallControlsState | null>(null);
  useEffect(() => host.subscribe(setState), [host]);
  return state;
}

/** `value`, but turning on only after `onDelay` and off only after `offDelay`. */
export function useDelayed(value: boolean, onDelay: number, offDelay: number): boolean {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (value === shown) return;
    const timer = setTimeout(() => setShown(value), value ? onDelay : offDelay);
    return () => clearTimeout(timer);
  }, [value, shown, onDelay, offDelay]);
  return shown;
}

/** The level's last samples, taken every WAVE_SAMPLE_MS whatever arrives (the room sends a level only when it
 *  changes), so silence drains the wave instead of freezing old peaks. Muted, it is flat and starts over. */
export function useWave(level: number, muted: boolean): number[] {
  const latest = useRef(level);
  latest.current = muted ? 0 : level;
  const [levels, setLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0));
  // Drained flat and still silent there is nothing to sample: no render ten times a second for nothing, and no timer
  // either (desktop#149). A level arriving wakes it.
  const resting = muted || (level === 0 && levels.every((value) => value === 0));
  useEffect(() => {
    if (muted) {
      setLevels(Array(WAVE_BARS).fill(0));
      return;
    }
    if (resting) return;
    const sample = () => setLevels((previous) =>
      latest.current === 0 && previous.every((value) => value === 0) ? previous : [...previous.slice(1), latest.current]);
    // The level that woke it shows at once, not a sample's wait later.
    sample();
    const timer = setInterval(sample, WAVE_SAMPLE_MS);
    return () => clearInterval(timer);
  }, [muted, resting]);
  return levels;
}

export interface CardShell {
  /** All the card shows (its body, and what opens from it): the window's size, its margin added. */
  card: RefObject<HTMLDivElement | null>;
  /** The card's body, which the host keeps where it rests while the window grows around it; the whole card by default. */
  body: RefObject<HTMLDivElement | null>;
  panel: Panel;
  setPanel(panel: Panel): void;
  /** The controls that wait for the pointer are shown. */
  expanded: boolean;
  /** The creature is being dragged (the avatar's ring is put away, whatever else holds it out). */
  dragging: boolean;
  /** What the pointer is on (the card opens after SHOW_DELAY_MS on the creature or the card, folds after HIDE_DELAY_MS off
   *  both), the keyboard's focus in the card, and Escape. */
  zone: { aim(zone: "none" | "creature" | "card"): void; fold(): void; focusWithin(within: boolean): void; tap(): void };
  /** Runs a command unless the click guard holds it. */
  run(command: CallCommand): void;
  /** Does what the card does by itself (captions, a panel) unless the click guard holds it, as `run` does for commands. */
  guarded(action: () => void): void;
  /** Tells the app again what the card shows, if that changed: for a body that moved inside a window that kept its size (the avatar's
   *  creature, placed across its column), which no size observer sees. */
  relayout(): void;
  handlers: {
    onPointerEnter(): void; onPointerLeave(): void;
    onFocus(event: ReactFocusEvent<HTMLDivElement>): void; onBlur(event: ReactFocusEvent<HTMLDivElement>): void;
    onPointerDown(event: ReactPointerEvent<HTMLDivElement>): void; onPointerMove(event: ReactPointerEvent<HTMLDivElement>): void;
    onPointerUp(event: ReactPointerEvent<HTMLDivElement>): void; onPointerCancel(event: ReactPointerEvent<HTMLDivElement>): void;
    onClickCapture(event: ReactMouseEvent): void;
  };
}

/** The card's plumbing with its host. The click guard holds every command. */
export function useCardShell(host: CallControlsHost, state: CallControlsState, resizable?: { minWidth: number; minHeight: number }, zones = false): CardShell {
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const resizeRule = resizable ? resizable.minWidth + "x" + resizable.minHeight : "";
  const [domInside, setDomInside] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const guardUntil = useRef(0);
  const appearingUntil = useRef(0);
  const drag = useRef<{ x: number; y: number; moving: boolean; id: number } | null>(null);
  const dragged = useRef(false);

  const inside = state.pointerInside ?? domInside;
  const hovered = useDelayed(inside, SHOW_DELAY_MS, HIDE_DELAY_MS);
  // The avatar's ring (zones) comes out by what the pointer is on, never by the pointer nearing the window: the creature or the
  // ring opens it after SHOW_DELAY_MS, leaving both folds it after HIDE_DELAY_MS. Held out by a panel open, the app's "always" and
  // the keyboard's focus in the card (:focus-visible, never a control clicked with the pointer); those fold HIDE_DELAY_MS after they
  // let go. Escape folds at once. A drag puts it away. A tap on the creature (a touch has no hover) brings it out too.
  const [aim, setAim] = useState<"none" | "creature" | "card">("none");
  const [opened, setOpened] = useState(false);
  // In every format: the keyboard's focus in the card (the title card's dock comes out for it, and is then reached with Tab).
  const [focusIn, setFocusIn] = useState(false);
  // A tap on the creature (a touch, which has no hover) holds the card open until the next tap, Escape, a drag or a click outside.
  const [tapped, setTapped] = useState(false);
  const [escaped, setEscaped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const draggingNow = useRef(false);
  const wantOpen = aim !== "none";
  useEffect(() => {
    if (!zones || dragging || wantOpen === opened) return;
    const timer = setTimeout(() => setOpened(wantOpen), wantOpen ? SHOW_DELAY_MS : HIDE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [zones, dragging, wantOpen, opened]);
  const held = useDelayed(zones && (state.alwaysExpanded || panel !== null), 0, HIDE_DELAY_MS);
  const open = zones && !dragging && !escaped && (held || opened || focusIn || tapped);
  const expanded = zones ? open : state.alwaysExpanded || hovered || panel !== null || focusIn;
  const zone = {
    aim: useCallback((next: "none" | "creature" | "card") => {
      if (draggingNow.current) return;
      if (next !== "none") setEscaped(false);
      setAim(next);
    }, []),
    fold: useCallback(() => {
      setEscaped(true); setFocusIn(false); setTapped(false); setAim("none"); setOpened(false);
      const active = document.activeElement as HTMLElement | null;
      if (active?.closest(".avatar-controls, .avatar-side")) active.blur();
    }, []),
    focusWithin: useCallback((within: boolean) => { setFocusIn(within); if (within) setEscaped(false); }, []),
    tap: useCallback(() => { setEscaped(false); setTapped((now) => !now); }, []),
  };
  // The app says the pointer is not in the window: nothing is on the creature or the card.
  useEffect(() => { if (zones && state.pointerInside === false) setAim("none"); }, [zones, state.pointerInside]);

  // A panel left open closes once the pointer has been away a while; a click outside the card closes it at once (the
  // app tells the card about clicks elsewhere, which a window that is never focused does not see itself).
  useEffect(() => {
    if (!panel || inside) return;
    const timer = setTimeout(() => setPanel(null), PANEL_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [panel, inside]);
  // A press outside the card (the app's count of clicks elsewhere, or a press in the page outside it: the catalogue, a browser) closes
  // what is open and puts the controls away at once: the panel, a tap's hold, the pointer's opening and the keyboard's focus
  // (operator, 2026-12-04). The app's "always" keeps them out (it holds them by itself); the next time the pointer comes onto the
  // creature, a tap or Tab brings them back.
  const always = state.alwaysExpanded;
  const pressedOutside = useCallback(() => {
    setPanel(null); setTapped(false); setAim("none"); setOpened(false); setFocusIn(false);
    if (zones && !always) setEscaped(true);
    const active = document.activeElement as HTMLElement | null;
    if (active && card.current?.contains(active)) active.blur();
  }, [zones, always]);
  const outside = state.outsideClicks ?? 0;
  const seenOutside = useRef(outside);
  useEffect(() => {
    if (outside === seenOutside.current) return;
    seenOutside.current = outside;
    pressedOutside();
  }, [outside, pressedOutside]);
  const showing = zones ? open : panel !== null;
  useEffect(() => {
    if (!showing) return;
    const onPress = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || !card.current || card.current.contains(target)) return;
      pressedOutside();
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [showing, pressedOutside]);

  // The window is the card's size, margin included: the app sizes (and may move) it to what is shown, so every change
  // of size re-arms the click guard.
  const relayout = useRef<() => void>(() => {});
  useEffect(() => {
    const element = card.current;
    if (!element) return;
    let last = "";
    const report = () => {
      let box = element.getBoundingClientRect();
      if (!box.width || !box.height) return;
      let inner = body.current?.getBoundingClientRect();
      // The body sits at whole pixels in its window: what opens over it (a voice text, captions) is rarely whole pixels tall, and the
      // app places the window so that the body's box, in whole pixels, stays where it rests. A fraction left over would move the body on
      // the screen by it each time what is over it came or went; the card is padded by the rest of the pixel instead.
      if (inner && inner.width && inner.height) {
        const snap = (name: string, offset: number) => {
          const was = parseFloat(element.style.getPropertyValue(name)) || 0, raw = offset - was;
          const pad = Math.ceil(raw - 1e-3) - raw;
          return Math.abs(pad - was) > 1e-3 ? (element.style.setProperty(name, pad > 1e-3 ? pad + "px" : "0px"), true) : false;
        };
        const moved = [snap("--body-snap-x", inner.left - box.left), snap("--body-snap-y", inner.top - box.top)].some(Boolean);
        if (moved) { box = element.getBoundingClientRect(); inner = body.current!.getBoundingClientRect(); }
      }
      const cardBox = inner && inner.width && inner.height
        ? { x: Math.round(inner.left - box.left) + CARD_MARGIN, y: Math.round(inner.top - box.top) + CARD_MARGIN, width: Math.ceil(inner.width), height: Math.ceil(inner.height) }
        : undefined;
      const size = { width: Math.ceil(box.width) + 2 * CARD_MARGIN, height: Math.ceil(box.height) + 2 * CARD_MARGIN };
      const key = JSON.stringify([size, cardBox, resizeRule]);
      if (key === last) return;
      if (last) guardUntil.current = Date.now() + CLICK_GUARD_MS;
      last = key;
      host.layout({ ...size, ...(cardBox ? { card: cardBox } : {}), ...(resizable ? { resizable } : {}) });
    };
    report();
    relayout.current = report;
    const observer = new ResizeObserver(report);
    observer.observe(element);
    if (body.current && body.current !== element) observer.observe(body.current);
    return () => { observer.disconnect(); relayout.current = () => {}; };
  }, [host, resizeRule]);
  // Appearing is a change too (the pointer may have just come onto the card).
  useEffect(() => { if (expanded) guardUntil.current = Math.max(guardUntil.current, Date.now() + CLICK_GUARD_MS); }, [expanded]);

  // The keyboard's focus holds the controls out until a blur says it left, and none says so when what has it goes away (React hears no
  // blur of what it removes); a button turned off loses it a moment later. So it is never left there: it goes to `first`, else to the
  // microphone, else to hanging up, and the controls stay out for it.
  const keepFocus = useCallback((first?: string) => {
    const root = card.current, active = document.activeElement;
    if (!root || !active || (active !== document.body && !(active.matches(":disabled") && root.contains(active)))) return;
    for (const at of [first, ...HOLDS_FOCUS]) {
      const next = at && [...root.querySelectorAll<HTMLButtonElement>(at)].find((button) => !button.disabled);
      if (next) { next.focus(); return; }
    }
    setFocusIn(false);
  }, []);
  // A panel closed with the focus in it: back to what opened it, before the page is drawn without either.
  const lastPanel = useRef(panel);
  useLayoutEffect(() => {
    const closed = lastPanel.current;
    lastPanel.current = panel;
    if (closed && !panel && focusIn) keepFocus(OPENER[closed]);
  }, [panel, focusIn, keepFocus]);
  // Anything else: in an open panel, what opened it too.
  useEffect(() => {
    if (!focusIn || !card.current) return;
    const watch = new MutationObserver(() => keepFocus(panel && !document.activeElement?.closest("#call-controls") ? OPENER[panel] : undefined));
    watch.observe(card.current, { subtree: true, childList: true, attributeFilter: ["disabled"] });
    return () => watch.disconnect();
  }, [focusIn, panel, keepFocus]);

  // The card itself appearing under a pointer that was already there: whatever was about to be pressed was not on it. As it is first
  // drawn, and as its window is shown (the app keeps the page loaded in a hidden one). Never as the pointer arrives.
  useEffect(() => {
    const appears = () => {
      if (document.visibilityState !== "visible") return;
      appearingUntil.current = Date.now() + CLICK_GUARD_MS;
      guardUntil.current = Math.max(guardUntil.current, appearingUntil.current);
    };
    appears();
    document.addEventListener("visibilitychange", appears);
    return () => document.removeEventListener("visibilitychange", appears);
  }, []);

  // The click guard is for a pointer landing on controls that just appeared; a key press is never that (spec §2.4).
  const keyboardClick = useRef(false);
  const free = () => keyboardClick.current || Date.now() >= guardUntil.current;
  const run = (command: CallCommand) => { if (free()) host.run(command); };
  const guarded = (action: () => void) => { if (free()) action(); };

  // Dropped: the card comes back (after SHOW_DELAY_MS) if the pointer is on the creature, or at once if it is always shown.
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moving) return;
    host.drag("end");
    if (!zones) return;
    draggingNow.current = false;
    setDragging(false);
    if (document.elementFromPoint?.(event.clientX, event.clientY)?.closest(".avatar-figure")) { setEscaped(false); setAim("creature"); }
  };

  const handlers: CardShell["handlers"] = {
    onPointerEnter: () => setDomInside(true),
    onPointerLeave: () => { setDomInside(false); if (zones) setAim("none"); },
    // The avatar's own parts say it for themselves (CallCard AvatarCard).
    onFocus: (event) => { if (!zones && keyboardFocus(event.target)) setFocusIn(true); },
    onBlur: (event) => { if (!zones && !event.currentTarget.contains(event.relatedTarget)) setFocusIn(false); },
    onPointerDown(event) {
      dragged.current = false;
      const target = event.target as Element;
      // A press anywhere in the card but in an open panel or on what opens it closes the panel.
      if (panel && !target.closest(`.card-panel, .card-panel-card, .card-conversations-button, .${PANEL_TOGGLE}`)) setPanel(null);
      // Dragging from anywhere but a button: past the threshold it moves the window.
      // The avatar's voice text is inert, as the room's are: a press on it moves nothing (its button acts).
      if (event.button > 0 || target.closest("button, .card-panel, .card-panel-card, .card-grip, .ui-popover, .avatar-voice")) return;
      drag.current = { x: event.screenX, y: event.screenY, moving: false, id: event.pointerId };
    },
    onPointerMove(event) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      if (!d.moving) {
        if (Math.hypot(event.screenX - d.x, event.screenY - d.y) <= DRAG_THRESHOLD_PX) return;
        d.moving = true;
        dragged.current = true;
        setPanel(null);
        if (zones) {
          draggingNow.current = true;
          setDragging(true); setAim("none"); setOpened(false); setFocusIn(false); setTapped(false);
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        host.drag("start");
      }
      host.drag("move");
    },
    onPointerUp: (event) => {
      // A touch or a pen that pressed the creature and let go without dragging: a tap, which holds the controls out or puts them
      // away (the avatar's ring). A mouse has hover for that.
      const d = drag.current;
      if (zones && d && !d.moving && d.id === event.pointerId && (event.pointerType === "touch" || event.pointerType === "pen") && (event.target as Element).closest?.(".avatar-figure")) {
        setEscaped(false); setTapped((now) => !now);
      }
      endDrag(event);
    },
    onPointerCancel: (event) => endDrag(event),
    onClickCapture(event) {
      keyboardClick.current = event.detail === 0;
      // The dock's buttons are the call screen's, which ask the room themselves: the click guard holds them here. The title card's
      // comes out under the pointer; the picture's is always out, so only the card's appearing holds a press on it.
      const dock = (event.target as Element).closest("#call-controls");
      const held = dock?.closest(".title-card") ? !free() : !keyboardClick.current && Date.now() < appearingUntil.current;
      if (dock && held) { event.stopPropagation(); event.preventDefault(); }
      // After "Cancel sending" (its pill goes with it) nothing of the card keeps focus, which would hold the controls out; from the
      // keyboard, focus goes to the microphone, the call's nearest control.
      if ((event.target as Element).closest(".vcap .turn-cancel")) {
        const keyboard = event.detail === 0;
        setTimeout(() => { if (keyboard) card.current?.querySelector<HTMLElement>("#mute")?.focus(); else (document.activeElement as HTMLElement | null)?.blur(); });
      }
      if (keyboardClick.current) setTimeout(() => { keyboardClick.current = false; });
      if (dragged.current) { event.stopPropagation(); event.preventDefault(); dragged.current = false; }
    },
  };
  const relayoutNow = useCallback(() => relayout.current(), []);
  return { card, body, panel, setPanel, expanded, dragging, zone, run, guarded, relayout: relayoutNow, handlers };
}

/** A device as the card words it: a real device keeps its own name; the system's choice, an unnamed device and a
 *  chosen device that went away are said in the card's words. */
function deviceName(option: AudioDeviceOption, kind: "input" | "output", t: Translate): string {
  if (option.system) return t("card.systemDefault");
  if (option.missing) return t("card.deviceMissing");
  if (option.number) return t(kind === "input" ? "card.microphoneNumber" : "card.speakerNumber", { n: option.number });
  return option.label;
}

export function DevicePicker({ call, run, onDone, t }: { call: CallSnapshot; run: (command: CallCommand) => void; onDone(): void; t: Translate }) {
  const [open, setOpen] = useState<"input" | "output" | null>(null);
  const [asked, setAsked] = useState<{ kind: "input" | "output"; id: string } | null>(null);
  const devices = call.devices;
  // The room changes devices and says no by keeping the one it had: the card says so once the room has answered.
  const failed = !!asked && !!devices && !devices.busy && (asked.kind === "input" ? devices.inputId : devices.outputId) !== asked.id;
  // Once the room has confirmed the choice (it now has the device that was asked), the panel is done; a refusal keeps it open.
  const confirmed = !!asked && !!devices && !devices.busy && (asked.kind === "input" ? devices.inputId : devices.outputId) === asked.id;
  useEffect(() => {
    if (!confirmed) return;
    setAsked(null);
    onDone();
  }, [confirmed, onDone]);
  if (!devices) return null;
  const rows = [
    { kind: "input" as const, label: t("card.microphone"), Icon: MicrophoneIcon, options: devices.inputs, current: devices.inputId, usable: devices.available },
    { kind: "output" as const, label: t("card.speaker"), Icon: SpeakerIcon, options: devices.outputs, current: devices.outputId, usable: devices.available && devices.outputAvailable },
  ];
  return (
    <div className="card-panel devices" role="group" aria-label={t("card.devices")}>
      {rows.map((row) => {
        const current = row.options.find((option) => option.id === row.current);
        return (
          <div key={row.kind}>
            <button type="button" className="device-row" aria-expanded={open === row.kind} disabled={devices.busy || !row.usable}
              onClick={() => setOpen(open === row.kind ? null : row.kind)}>
              <row.Icon size={15} /><span className="device-kind">{row.label}</span>
              <span className="device-current">{current ? deviceName(current, row.kind, t) : t("card.systemDefault")}</span><ChevronIcon size={14} />
            </button>
            {open === row.kind && (
              <div className="device-options" role="listbox" aria-label={row.label}>
                {row.options.map((option) => (
                  <button type="button" role="option" key={option.id} aria-selected={option.id === row.current}
                    className="device-option" onClick={() => {
                      setOpen(null);
                      setAsked({ kind: row.kind, id: option.id });
                      run({ command: "select-audio-device", kind: row.kind, id: option.id });
                    }}>
                    <span className="check" aria-hidden="true">{option.id === row.current ? "✓" : ""}</span>{deviceName(option, row.kind, t)}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {!devices.available && <Text className="card-note">{t("card.devicesInSystem")}</Text>}
      {failed && <Text className="card-note" announce="polite">{t("card.deviceFailed")}</Text>}
    </div>
  );
}

/** One row's line in the card's words: where it runs, and a reach that is not normal (the dot says the rest; can't receive leads with
 *  its slashed tray). */
function conversationSub(row: ParticipantView, t: Translate) {
  const reach = row.reach === "holding" ? t("card.reach.holding") : row.reach === "offline" || !row.available ? t("card.reach.offline") : null;
  return (
    <>
      {row.machine && <span className="person-machine"><MachinesIcon size={11} /> {row.machine}</span>}
      {(row.harness || row.model) && <span className="person-harness">{row.harness && <AgentLogo logo={row.agent?.logo} size={11} />} {[row.model, row.effort].filter(Boolean).join(" · ")}</span>}
      {reach && <Text as="span" className="person-reach"> · {row.reach === "holding" && <StateGlyph kind="holding" size={12} />}{reach}</Text>}
    </>
  );
}

/** The conversation picker: the room's rows. Which can be chosen is the caller's. */
export function ConversationPicker({ call, disabled, onSelect, lead, t }: { call: CallSnapshot; disabled(row: ParticipantView): boolean; onSelect(threadId: string): void;
  lead?(row: ParticipantView): ReactNode; t: Translate }) {
  return (
    <div className="card-panel conversations" aria-label={t("card.conversations")}>
      <ConversationRows
        className="card-conversations"
        rows={call.participants}
        disabled={disabled}
        onSelect={onSelect}
        sub={(row) => conversationSub(row, t)}
        lead={lead}
        aside={(row) => (hasUnread(row, null) ? <StatusDot kind="attention" size="xs" className="card-unread" label={t("state.unread")} /> : null)}
      />
    </div>
  );
}
