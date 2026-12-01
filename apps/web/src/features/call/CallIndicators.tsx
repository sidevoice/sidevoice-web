import { useRoomStore } from "../../state/room-store";
import { Button, Keys, Tooltip } from "@sidevoice/ui/primitives";
import { CallIcon, CaptionsIcon, CaptionsOffIcon, HangupIcon, MicrophoneIcon, MicrophoneOffIcon, SkipIcon } from "@sidevoice/ui/icons";
import { setCaptions, useCaptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import { shortcutTip } from "../shortcuts/ShortcutKeys";
import { ariaKeyShortcuts, shortcutCombo } from "../../state/shortcuts";
import { useBindings } from "../../state/use-shortcuts";
import { host } from "../../host";
import { cn } from "@sidevoice/ui";
import { useOnboardingIfAny } from "../onboarding/onboarding-context";

/* The lights of the call bar, and the facts the room's notices say about the microphone (MicrophoneNotices). Each one is a
 * projection of the session store and nothing else writes them: the runtime records the fact, React paints it. The microphone level is the one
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

/** The microphone gives no sound though the person has not muted it: its device is held elsewhere (another app, the
 *  system), as the voice reports it (microphone "muted"). Said by the room's notices (MicrophoneNotices), and by the
 *  microphone's button itself (its tooltip, its description, the warning it wears). */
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

/** The microphone not allowed here: the call is joined anyway, to listen (operator, 2026-10-28, replacing the hold of
 *  2026-10-16), and the runtime gives the call its microphone as soon as it can be had. Not while its state is still being
 *  read at start: nothing is claimed before it is known. Outside the setup's provider (a piece drawn alone), never. */
export function useListenOnly() {
  const microphone = useOnboardingIfAny()?.microphone;
  return !!microphone && !microphone.ready && microphone.state !== "checking";
}

/** The id of the words that say the call listens only (the room's notice, MicrophoneNotices): the call button's description. */
export const LISTEN_ONLY_WHY = "connect-why";

export function CallButton() {
  const call = useRoomStore((state) => state.call);
  // Listening only, the button is described by the room's notice that says so (operator, 2026-12-01: an Alert in the room's
  // notices, no longer a note over the bar); its words stay in the page, hidden, once the notice is put away.
  const listenOnly = useListenOnly();
  return (
    <Tooltip action content={call.label}>
      <Button id="connect" variant="primary" size="icon" className={cn("call-button", call.joined && "joined", call.busy && "reconnecting")}
        aria-label={call.label} aria-describedby={listenOnly ? LISTEN_ONLY_WHY : undefined} onClick={() => void window.sidevoiceActions?.toggleCall()}>
        {call.joined ? <HangupIcon /> : <CallIcon />}
      </Button>
    </Tooltip>
  );
}

/** The microphone's pill. Silent (useMicSilent), the microphone's button wears the warning; the room's notices say why. */
export function MicControl({ children }: { children: React.ReactNode }) {
  const mic = useRoomStore((state) => state.mic);
  const silent = useMicSilent();
  return <div id="mic-control" className="mic-control" data-muted={String(!mic.enabled)} data-silent={silent ? true : undefined}>
    {children}
  </div>;
}
