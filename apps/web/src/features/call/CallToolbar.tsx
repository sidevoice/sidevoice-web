import { useRef, type ReactNode, type SyntheticEvent } from "react";
import { Button, PopoverSurface, Tooltip } from "@sidevoice/ui/primitives";
import { JoinStatus } from "./JoinStatus";
import { AudioDevices } from "./AudioDevices";
import { CallButton, CaptionsButton, MicControl, MuteButton, SkipButton } from "./CallIndicators";
import { MoreVerticalIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";

/* The call's secondary actions, behind ⋮ beside the call's own, opening upwards. Its id and class are the runtime's:
 * it binds the statistics dialog to #stats-open, closes the menu when the statistics open, and closes it on a click
 * outside or Escape (`.call-menu`). However it closes, focus that was in it, or went nowhere, goes back to ⋮; focus a
 * dialog took stays there. Settings is the header's gear (RoomHeader). */
function returnFocus(event: SyntheticEvent<HTMLDetailsElement>) {
  const menu = event.currentTarget;
  const now = document.activeElement;
  if (!menu.open && (!now || now === document.body || menu.contains(now))) menu.querySelector("summary")?.focus();
}

function CallMenu() {
  const t = translator();
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details id="call-menu" className="call-menu" ref={menu} onToggle={returnFocus}>
      <Tooltip action content={t("header.menu")}>
        <summary className="call-button" aria-label={t("header.menu")}><MoreVerticalIcon size={22} /></summary>
      </Tooltip>
      <div className="call-menu-panel" onClick={() => { if (menu.current) menu.current.open = false; }}>
        {/* The surface and the row every menu has, drawn in place: the details opens it, not a trigger of the module. */}
        <PopoverSurface label={t("header.menu")} layout="rows" className="call-menu-surface">
          <Button id="stats-open" variant="ghost" tone="neutral">{t("header.stats")}</Button>
        </PopoverSurface>
      </div>
    </details>
  );
}

/** The dock's tray: the microphone's group, captions, skip and the call; the room's ⋮ after them (`children`). `devices`: the caret at the
 *  group's start, the devices' panel's unless told. `micDescription`: said after the microphone's name. */
function Dock({ devices = <AudioDevices />, micDescription, children }: { devices?: ReactNode; micDescription?: string; children?: ReactNode }) {
  const t = translator();
  return (
    <div className="call-actions">
      {/* The devices' caret at the group's start, then the level's meter (drawn, unseen by a screen reader, which reads the
          one meter before it) snug against the microphone, which it sits on. */}
      <MicControl>
        <span id="mic-level-meter" className="sr-only" role="meter" aria-label={t("toolbar.micLevel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} />
        {devices}
        <span className="mic-meter" aria-hidden="true"><span className="mic-meter-level" /></span>
        <MuteButton description={micDescription} />
      </MicControl>
      <CaptionsButton />
      <SkipButton />
      <span className="call-divider" aria-hidden="true" />
      <CallButton />
      {children}
    </div>
  );
}

/* The room's call bar, the dock: the call's controls in the middle — the microphone's group (the devices' caret, the level's meter
 * and the microphone), captions, skip, the call, and ⋮ — in one raised tray under the join's line. It is the
 * one thing that floats on the page. The tray's hairlines part the call from what tunes it and ⋮ from the call (call-view.css "the call bar is
 * the dock" and "the microphone's group"). */
export function CallToolbar() {
  return (
    <footer className="call-bar">
      <div className="controls" id="call-controls">
        <JoinStatus />
        <Dock><span className="call-divider" aria-hidden="true" /><CallMenu /></Dock>
      </div>
    </footer>
  );
}

/* The same dock on the desktop app's floating card, small (call-card.css): no ⋮ (nothing of it belongs on a card) and no join line.
 * `flat`: its buttons on the card itself, with no tray (a card that is little more than the dock). */
export function CardCallBar({ flat, ...props }: { flat?: boolean; devices?: ReactNode; micDescription?: string }) {
  return (
    <footer className="call-bar card-call-bar" data-flat={flat || undefined}>
      <div className="controls" id="call-controls"><Dock {...props} /></div>
    </footer>
  );
}
