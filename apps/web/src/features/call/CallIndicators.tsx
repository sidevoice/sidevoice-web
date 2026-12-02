import { useRoomStore } from "../../state/room-store";
import { Button, IconSwap, Keys, Tooltip } from "@sidevoice/ui/primitives";
import { CallIcon, CaptionsIcon, CaptionsOffIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, SkipIcon } from "@sidevoice/ui/icons";
import { setCaptions, useCaptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import { shortcutTip } from "../shortcuts/ShortcutKeys";
import { ariaKeyShortcuts, shortcutCombo } from "../../state/shortcuts";
import { useBindings } from "../../state/use-shortcuts";
import { host } from "../../host";
import { cn } from "@sidevoice/ui";
import { LISTEN_ONLY_WHY, useListenOnly, useMicSilent } from "./microphone-facts";
import type { DockDevices } from "../../lib/dock-devices";
import { CaptionsMenu } from "./CaptionsChoice";
import type { LevelDisplay } from "../../lib/level-display";

/* The lights of the call bar. Each one is a projection of the session store and nothing else
 * writes them: the runtime records the fact, React paints it. The microphone level is the one
 * exception, and it is not in the store — it changes with every reading, so the runtime writes it onto the page
 * itself (`--mic-level` on #mic-control, which the devices button's VoiceBars meter reads). */

/* Skip what is sounding without saying anything: speaking over a reply to stop it also sends a message. Only this
 * device skips; the reply stays written. */
export function SkipButton() {
  const t = translator();
  const playing = useRoomStore((state) => state.facts.botLive);
  useBindings();
  return (
    <Tooltip action content={shortcutTip(t("toolbar.skip"), "skip")}>
      <Button id="skip-reply" variant="ghost" size="icon" className="call-button" disabled={!playing} aria-label={t("toolbar.skip")} aria-keyshortcuts={ariaKeyShortcuts("skip")}
        onClick={() => window.sidevoiceActions?.skipReply()}>
        <SkipIcon size={22} />
      </Button>
    </Tooltip>
  );
}


/* Captions: what is said, in balloons on the stage. On unless turned off; the same choice as the desktop app's floating
 * card (state/captions.ts, sidevoice-web#239). `menu`: the dock's captions choice is the caret beside it (lib/captions-look.ts,
 * an open decision): the button and the caret in one group, the button still turning them on and off in one press. */
export function CaptionsButton({ menu = false }: { menu?: boolean }) {
  const t = translator();
  const on = useCaptions();
  const label = t(on ? "toolbar.captionsHide" : "toolbar.captionsShow");
  const button = (
    <Tooltip action content={label}>
      <Button id="captions-toggle" variant="ghost" size="icon" className="call-button" aria-label={label} aria-pressed={on} onClick={() => setCaptions(!on)}>
        <IconSwap show={on ? "on" : "off"} faces={{ on: <CaptionsIcon size={22} />, off: <CaptionsOffIcon size={22} /> }} />
      </Button>
    </Tooltip>
  );
  return menu ? <div className="captions-control" data-menu="">{button}<CaptionsMenu /></div> : button;
}

export function MuteButton() {
  const mic = useRoomStore((state) => state.mic);
  const silent = useMicSilent();
  const t = translator();
  useBindings();
  // What holding the microphone open says, with the key now chosen for it: nothing about a hold when none is.
  const holdKey = shortcutCombo("holdToTalk", host().identity.shortcutModifier, t("settings.shortcuts.space"));
  const text = silent ?? mic.title;
  // The keys that work this button: mute's, and the one held to talk where the hold is offered (as the tooltip says it).
  const keyShortcuts = [ariaKeyShortcuts("mute"), holdKey && !mic.disabled ? ariaKeyShortcuts("holdToTalk") : undefined].filter(Boolean).join(" ") || undefined;
  // Under it, what holding the microphone open says, with the key now chosen for it as a cap: nothing when none is.
  const hint = !silent && !mic.disabled && holdKey ? t("session.mic.holdHint", { key: "\u0000" }).split("\u0000").flatMap((part, index) => index ? [<Keys key="k" combo={holdKey} />, part] : [part]) : undefined;
  return (
    <Tooltip action content={shortcutTip(text, "mute", hint)}>
      <Button id="mute" variant="ghost" size="icon" className={cn("call-button", mic.holding && "holding")} aria-label={mic.label}
        aria-description={silent ?? undefined} data-silent={silent ? true : undefined}
        aria-pressed={mic.pressed} disabled={mic.disabled} aria-keyshortcuts={keyShortcuts}
        onClick={() => window.sidevoiceActions?.toggleMic()}>
        <IconSwap show={mic.pressed ? "off" : "on"} faces={{ on: <MicrophoneIcon size={22} />, off: <MicrophoneOffIcon size={22} /> }} />
      </Button>
    </Tooltip>
  );
}

export function CallButton() {
  const t = translator();
  const call = useRoomStore((state) => state.call);
  // Listening only (the call joined without the microphone allowed), the button is described by the words that say so,
  // wherever the page says them (LISTEN_ONLY_WHY); nothing of its own over the bar.
  const listenOnly = useListenOnly();
  return (
    <Tooltip action content={call.label}>
      <Button id="connect" variant="primary" size="icon" className={cn("call-button", call.joined && "joined", call.busy && "reconnecting")}
        aria-label={call.label} aria-describedby={listenOnly ? LISTEN_ONLY_WHY : undefined} onClick={() => void window.sidevoiceActions?.toggleCall()}>
        <IconSwap show={call.joined ? "hangup" : "call"} faces={{ call: <CallIcon />, hangup: <HangupIcon /> }} />
      </Button>
    </Tooltip>
  );
}

/** The microphone's pill. Silent (useMicSilent), the microphone's button wears the warning; its tooltip and description say
 *  why. The room's call bar marks it with a dot on the button's rim and its icon dimmed (call-view.css "the silent microphone's
 *  mark on the room's bar"); the dot is this pill's `.mic-silent-mark`, in the page only while silent and unseen by a screen
 *  reader (the button's description says it). The floating card draws none of it: a warning ring round the button instead.
 *  `devices`: the dock's devices trigger this pill holds, where the room's bar draws an option of that open decision
 *  (lib/dock-devices.ts): the pill says which (`data-devices`, for the CSS) and holds the level's disc behind the microphone's
 *  icon, which stands in for the level's five bars there; today's pill (and the floating card's) says nothing and holds none.
 *  `level`: where the room's bar shows the microphone's level, where it draws an option of that open decision
 *  (lib/level-display.ts): the pill says which (`data-level`, for the CSS) and holds the disc where the disc shows it (`disc`,
 *  or today's with a trigger option); the bars of `bars` are the caller's to place. Today's says nothing. */
export function MicControl({ devices = "current", level = "current", children }: { devices?: DockDevices; level?: LevelDisplay; children: React.ReactNode }) {
  const mic = useRoomStore((state) => state.mic);
  const silent = useMicSilent();
  const option = devices === "current" ? undefined : devices;
  const shown = level === "current" ? undefined : level;
  const disc = shown ? shown === "disc" : !!option;
  return <div id="mic-control" className="mic-control" data-muted={String(!mic.enabled)} data-silent={silent ? true : undefined} data-devices={option} data-level={shown}>
    {children}
    {disc && <span className="mic-level-disc" aria-hidden="true" />}
    {silent && <span className="mic-silent-mark" aria-hidden="true" />}
  </div>;
}
