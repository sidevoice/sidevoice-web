import { useRoomStore } from "../../state/room-store";
import { Button } from "../../components/ui/Button";
import { CallIcon, CaptionsIcon, CaptionsOffIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, SkipIcon, WarningIcon } from "../../components/ui/Icons";
import { setCaptions, useCaptions } from "../../state/captions";
import { translator, type MessageKey } from "../../i18n/translator";
import { Tooltip } from "../../components/ui/Tooltip";
import { Keys, shortcutTip } from "../../components/ui/Keycaps";
import { ariaKeyShortcuts, shortcutCombo } from "../../state/shortcuts";
import { useBindings } from "../../state/use-shortcuts";
import { host } from "../../host";
import { cn } from "../../lib/cn";
import { useOnboardingIfAny } from "../onboarding/onboarding-context";

/* The lights and notes of the call bar. Each one is a projection of the session store and nothing else
 * writes them: the runtime records the fact, React paints it. The microphone level is the one
 * exception, and it is not in the store — it changes with every reading, so the runtime writes it onto the page
 * itself (MicWave). */

export function ScreenLock() {
  const t = translator();
  const lock = useRoomStore((state) => state.screenLock);
  return (
    <span id="screen-lock" className="screen-lock" role="status" data-state={lock.state || undefined} hidden={!lock.state}>
      <i className="screen-lock-dot" aria-hidden="true" />
      <span id="screen-lock-text" className="sr-only">{lock.state && lock.note ? t(lock.note as MessageKey) : ""}</span>
    </span>
  );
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
        {on ? <CaptionsIcon size={22} /> : <CaptionsOffIcon size={22} />}
      </Button>
    </Tooltip>
  );
}

/* The microphone's level, as five bars on the devices' button at the left of the microphone (as Meet, and the room
 * before): the runtime writes it as `--mic-level` on #mic-control on every reading, and the bars take their height from
 * it in CSS (call-view.css), so no render happens per reading. */
export function MicWave() {
  return <span className="mic-wave" aria-hidden="true"><i><b /></i><i><b /></i><i><b /></i><i><b /></i><i><b /></i></span>;
}

/** The microphone gives no sound though the person has not muted it: its device is held elsewhere (another app, the
 *  system), as the voice reports it (microphone "muted"). */
export function useMicSilent() {
  const t = translator();
  const silent = useRoomStore((state) => !!state.facts.ws && state.mic.enabled && state.facts.voiceState?.microphone === "muted");
  return silent ? t("mic.silent") : null;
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
        {mic.pressed ? <MicrophoneOffIcon size={22} /> : <MicrophoneIcon size={22} />}
      </Button>
    </Tooltip>
  );
}

export function CallButton() {
  const t = translator();
  const call = useRoomStore((state) => state.call);
  const onboarding = useOnboardingIfAny();
  // The microphone not allowed: the call is joined anyway, to listen (operator, 2026-10-28, replacing the hold of
  // 2026-10-16). A calm note says the agents cannot hear the person and where to allow it; the runtime gives the call
  // its microphone as soon as it can be had.
  const listenOnly = !(onboarding?.microphone?.ready ?? true);
  return (<span className="call-held">
    {listenOnly && <span id="connect-why" className="call-listen-note" role="status"><MicrophoneOffIcon size={14} />{t("call.listenOnly")}</span>}
    <Tooltip action content={call.label}>
      <Button id="connect" variant="primary" size="icon" className={cn("call-button", call.joined && "joined", call.busy && "reconnecting")}
        aria-label={call.label} aria-describedby={listenOnly ? "connect-why" : undefined} onClick={() => void window.sidevoiceActions?.toggleCall()}>
        {call.joined ? <HangupIcon /> : <CallIcon />}
      </Button>
    </Tooltip>
  </span>);
}

export function MicControl({ children }: { children: React.ReactNode }) {
  const mic = useRoomStore((state) => state.mic);
  const silent = useMicSilent();
  return <div id="mic-control" className="mic-control" data-muted={String(!mic.enabled)} data-silent={silent ? true : undefined}>
    {silent && <span className="mic-silent-note" role="status"><WarningIcon size={14} />{silent}</span>}
    {children}
  </div>;
}
