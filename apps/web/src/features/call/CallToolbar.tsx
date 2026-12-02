import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Button, Tooltip } from "@sidevoice/ui/primitives";
import { JoinStatus } from "./JoinStatus";
import { AudioDevices, AudioDevicesBeside } from "./AudioDevices";
import { CallButton, CaptionsButton, MicControl, MuteButton, SkipButton } from "./CallIndicators";
import { MoreVerticalIcon } from "@sidevoice/ui/icons";
import { NARROW_QUERY, useMedia } from "../../state/call-layout";
import { TranscriptEntry } from "./TranscriptEntry";
import { translator } from "../../i18n/translator";
import { useDockDevices } from "../../lib/dock-devices";
import { useCaptionsChoice } from "../../lib/captions-look";
import { useLevelDisplay } from "../../lib/level-display";
import { VoiceBars } from "../conversation/VoiceBars";

/* The call's secondary actions, behind ⋮ beside the call's own, opening upwards. Its id and class are the runtime's:
 * it binds the statistics dialog to #stats-open, closes the menu when the statistics open, and closes it on a click
 * outside or Escape (`.call-menu`). However it closes, focus that was in it, or went nowhere, goes back to ⋮; focus a
 * dialog took stays there. Settings is the header's gear (RoomHeader). */
function returnFocus(event: SyntheticEvent<HTMLDetailsElement>) {
  const menu = event.currentTarget;
  const now = document.activeElement;
  if (!menu.open && (!now || now === document.body || menu.contains(now))) menu.querySelector("summary")?.focus();
}

/* `devices`: the dock's devices trigger lives here (lib/dock-devices.ts "menu"): the menu's first item, Microphone and speaker,
 * opens the microphone's panel beside ⋮ as the menu closes, focus in the panel; however the panel closes, focus that was in it,
 * or went nowhere, goes back to ⋮. The menu is drawn beside that panel's anchor whatever the option, so changing it never draws
 * the menu anew: the runtime bound #stats-open once, as the page started. */
function CallMenu({ devices = false }: { devices?: boolean }) {
  const t = translator();
  const menu = useRef<HTMLDetailsElement>(null);
  const [choosing, setChoosing] = useState(false);
  // Out of ⋮, the panel it opened goes with it (and does not come back by itself if the option does).
  useEffect(() => { if (!devices) setChoosing(false); }, [devices]);
  const chosen = (open: boolean) => {
    setChoosing(open);
    if (!open) window.setTimeout(() => { const now = document.activeElement; if (!now || now === document.body) menu.current?.querySelector("summary")?.focus(); });
  };
  const details = (
    <details id="call-menu" className="call-menu" ref={menu} onToggle={returnFocus}>
      <Tooltip action content={t("header.menu")}>
        <summary className="call-button" aria-label={t("header.menu")}><MoreVerticalIcon size={22} /></summary>
      </Tooltip>
      <div className="call-menu-panel" onClick={() => { if (menu.current) menu.current.open = false; }}>
        {devices && <Button id="devices-open" variant="ghost" tone="neutral" size="sm" aria-haspopup="dialog" onClick={() => chosen(true)}>{t("devices.toggle")}</Button>}
        <Button id="stats-open" variant="ghost" tone="neutral" size="sm">{t("header.stats")}</Button>
      </div>
    </details>
  );
  return <AudioDevicesBeside anchor={details} open={devices && choosing} onOpenChange={chosen} />;
}

/* The room's call bar, the dock: the call's controls in the middle — the microphone with its level, captions, skip, the call,
 * and ⋮ — in one raised tray under the join's line, and the transcript's button at the right edge. The tray's hairlines part
 * the call from what tunes it and ⋮ from the call (call-view.css "the room's call bar: the dock"). */
export function CallToolbar() {
  const t = translator();
  const narrow = useMedia(NARROW_QUERY);
  // The dock's devices trigger (an open decision, lib/dock-devices.ts): today's at the microphone's start, a caret there or after it,
  // a badge on it, or none (⋮ holds it). After the microphone, its stop is after the microphone's too, as it is seen.
  const devices = useDockDevices();
  // Where a person chooses whose captions show and their size (an open decision, lib/captions-look.ts): a caret beside the
  // captions button, or elsewhere (Settings) or nowhere (today's), where the button stands alone.
  const captionsMenu = useCaptionsChoice() === "menu";
  // Where the microphone's level shows (an open decision, lib/level-display.ts): the five bars at the microphone's start are
  // today's button's own; with a caret, a badge or none (⋮) they are a meter of their own here, before the microphone.
  const level = useLevelDisplay();
  const bars = level === "bars" && devices !== "current";
  return (
    <footer className="call-bar">
      <div className="controls" id="call-controls">
        <JoinStatus />
        <div className="call-actions">
          <MicControl devices={devices} level={level}>
            <span id="mic-level-meter" className="sr-only" role="meter" aria-label={t("toolbar.micLevel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} />
            {devices !== "caret-end" && devices !== "menu" && <AudioDevices look={devices} />}
            {bars && <span className="mic-level-bars" aria-hidden="true"><VoiceBars variant="meter" className="mic-wave" /></span>}
            <MuteButton />
            {devices === "caret-end" && <AudioDevices look={devices} />}
          </MicControl>
          <CaptionsButton menu={captionsMenu} />
          <SkipButton />
          <span className="call-divider" aria-hidden="true" />
          <CallButton />
          <span className="call-divider" aria-hidden="true" />
          <CallMenu devices={devices === "menu"} />
        </div>
      </div>
      {/* On a desktop, the transcript's button at the bar's right end, a round button as the bar's, level with them. */}
      {!narrow && <div className="call-bar-end"><TranscriptEntry /></div>}
    </footer>
  );
}

/* The call's controls alone, for the desktop app's floating card: the microphone with its level and devices, captions,
 * skip and the call, the same components as above, in the card's own bar (the tray of sunken round buttons, not the dock);
 * no ⋮ (nothing of it belongs on a card), no join line, no transcript. A silent microphone wears a warning ring there instead
 * of the room's dot and dimmed icon (the card has no notices to say the rest). */
export function CardCallBar() {
  const t = translator();
  return (
    <footer className="call-bar card-call-bar">
      <div className="controls" id="call-controls">
        <div className="call-actions">
          <MicControl>
            <span id="mic-level-meter" className="sr-only" role="meter" aria-label={t("toolbar.micLevel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} />
            <AudioDevices />
            <MuteButton />
          </MicControl>
          <CaptionsButton />
          <SkipButton />
          <CallButton />
        </div>
      </div>
    </footer>
  );
}
