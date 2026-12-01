import { useRoomStore } from "../../state/room-store";
import { translator } from "../../i18n/translator";
import { useOnboardingIfAny } from "../onboarding/onboarding-context";
import { useMicSilentLook } from "../../lib/mic-silent-look";

/* What keeps the agents from hearing the person, as facts: the microphone not allowed here (listening only), or allowed and
 * not muted but giving no sound (silent). Projections of the setup's microphone and of the session store, which nothing
 * here writes; whoever says them (the call bar, the room's notices) reads them from here. */

/** The microphone not allowed here: the call is joined anyway, to listen (operator, 2026-10-28, replacing the hold of
 *  2026-10-16), and the runtime gives the call its microphone as soon as it can be had. Not while its state is still being
 *  read at start: nothing is claimed before it is known. Outside the setup's provider (a piece drawn alone), never. */
export function useListenOnly() {
  const microphone = useOnboardingIfAny()?.microphone;
  return !!microphone && !microphone.ready && microphone.state !== "checking";
}

/** Whether this device has a microphone permission to allow at all, and so a Settings › Permissions to send the person to:
 *  not where there is nothing to ask (`none`, SettingsDialog then draws no Permissions), nor where it is not known. */
export function useMicrophoneAskable() {
  const state = useOnboardingIfAny()?.microphone?.state;
  return state !== undefined && state !== "none";
}

/** The id of the words that say the call listens only: the call button's description. Whoever says them gives them this id
 *  while listening only, and keeps them in the page (hidden, if need be) for as long as it lasts. */
export const LISTEN_ONLY_WHY = "connect-why";

/** The microphone gives no sound though the person has not muted it: its device is held elsewhere (another app, the
 *  system), as the voice reports it (microphone "muted"). Its words, or null. */
export function useMicSilent() {
  const t = translator();
  const silent = useRoomStore((state) => !!state.facts.ws && state.mic.enabled && state.facts.voiceState?.microphone === "muted");
  return silent ? t("mic.silent") : null;
}

/** The silent microphone's words while they are the reason the agents cannot hear: not while listening only, which is the
 *  reason then. Null otherwise. */
export function useMicSilentReason() {
  const silent = useMicSilent();
  const listenOnly = useListenOnly();
  return silent && !listenOnly ? silent : null;
}

/** Where the silent microphone is said on the microphone itself (V10 option B, open: lib/mic-silent-look.ts) rather than in the
 *  room's notices: its words while they are the reason; null in today's look, and while they are not. */
export function useMicSilentOnTheMic() {
  const reason = useMicSilentReason();
  return useMicSilentLook() === "button" ? reason : null;
}
