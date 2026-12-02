import { useRoomStore } from "../../state/room-store";
import { Button, IconSwap, Keys, TextSwap, Tooltip } from "@sidevoice/ui/primitives";
import { CallIcon, CaptionsIcon, CaptionsOffIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, SkipIcon, WarningIcon } from "@sidevoice/ui/icons";
import { setCaptions, useCaptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import { shortcutTip } from "../shortcuts/ShortcutKeys";
import { ariaKeyShortcuts, shortcutCombo } from "../../state/shortcuts";
import { useBindings } from "../../state/use-shortcuts";
import { host } from "../../host";
import { cn } from "@sidevoice/ui";
import { LISTEN_ONLY_WHY, useListenOnly, useMicSilent } from "./microphone-facts";
import type { DockDevices } from "../../lib/dock-devices";

/* The lights of the call bar. Each one is a projection of the session store and nothing else
 * writes them: the runtime records the fact, React paints it. The microphone level is the one
 * exception, and it is not in the store — it changes with every reading, so the runtime writes it onto the page
 * itself (`--mic-level` on #mic-control, which the devices button's VoiceBars meter reads). */

/** A call button's short word (toolbar.label.*): words found in the button's name in every language, so what is seen is what is
 *  said. Drawn by the call bar options that show one (lib/callbar.ts: the squarer tiles under every icon, the block's call beside
 *  its handset), hidden in every other bar (call-view.css .call-label); a word that changes with its button crossfades as its
 *  icon does, in the widest word's room. The button's name is its aria-label, so this adds nothing to what is heard. `unsaid`:
 *  kept in its place but not shown, while the button's name says something else (the microphone's "Choose a conversation…"). */
export function CallLabel<K extends string>({ show, faces, unsaid = false }: { show: NoInfer<K>; faces: Record<K, string>; unsaid?: boolean }) {
  return <TextSwap className={cn("call-label", unsaid && "call-label-unsaid")} show={show} faces={faces} />;
}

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
        <CallLabel show="skip" faces={{ skip: t("toolbar.label.skip") }} />
      </Button>
    </Tooltip>
  );
}


/* Captions: what is said, in balloons on the stage. On unless turned off; the same choice as the desktop app's floating
 * card (state/captions.ts, sidevoice-web#239). */
export function CaptionsButton() {
  const t = translator();
  const on = useCaptions();
  const label = t(on ? "toolbar.captionsHide" : "toolbar.captionsShow");
  return (
    <Tooltip action content={label}>
      <Button id="captions-toggle" variant="ghost" size="icon" className="call-button" aria-label={label} aria-pressed={on} onClick={() => setCaptions(!on)}>
        <IconSwap show={on ? "on" : "off"} faces={{ on: <CaptionsIcon size={22} />, off: <CaptionsOffIcon size={22} /> }} />
        <CallLabel show="captions" faces={{ captions: t("toolbar.label.captions") }} />
      </Button>
    </Tooltip>
  );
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
        <CallLabel show={mic.pressed ? "unmute" : "mute"} faces={{ mute: t("toolbar.label.mute"), unmute: t("toolbar.label.unmute") }} unsaid={mic.disabled} />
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
        <CallLabel show={call.joined ? "leave" : "join"} faces={{ join: t("toolbar.label.join"), leave: t("toolbar.label.leave") }} />
      </Button>
    </Tooltip>
  );
}

/** The microphone's pill. Silent (useMicSilent), the microphone's button wears the warning; its tooltip and description say
 *  why. How the button is marked is an open decision (lib/mic-silent-mark.ts): today's ring, or one of the options the room's
 *  call bar draws from `data-sv-mic-mark` (call-view.css "the silent microphone's mark"). Two of them draw a mark of their
 *  own over the button, this pill's `.mic-silent-mark` (a dot at its corner, or the warning glyph at the icon's foot): in
 *  the page only while silent, unseen by a screen reader (the button's description says it), and drawn by no other option.
 *  `devices`: the dock's devices trigger this pill holds, where the room's bar draws an option of that open decision
 *  (lib/dock-devices.ts): the pill says which (`data-devices`, for the CSS) and holds the level's disc behind the microphone's
 *  icon, which stands in for today's bars there; today's pill (and the floating card's) says nothing and holds none. */
export function MicControl({ devices = "current", children }: { devices?: DockDevices; children: React.ReactNode }) {
  const mic = useRoomStore((state) => state.mic);
  const silent = useMicSilent();
  const option = devices === "current" ? undefined : devices;
  return <div id="mic-control" className="mic-control" data-muted={String(!mic.enabled)} data-silent={silent ? true : undefined} data-devices={option}>
    {children}
    {option && <span className="mic-level-disc" aria-hidden="true" />}
    {silent && <span className="mic-silent-mark" aria-hidden="true"><WarningIcon size={14} /></span>}
  </div>;
}
