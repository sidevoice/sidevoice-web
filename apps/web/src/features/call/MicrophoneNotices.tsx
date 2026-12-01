import { useContext, useEffect, useState } from "react";
import { Alert, Button } from "@sidevoice/ui/primitives";
import { AllowIcon, MicrophoneIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { RoomStoreContext } from "../../state/room-store";
import { openSettings } from "../settings/open-settings";
import { MICROPHONE_PICKER } from "./AudioDevices";
import { LISTEN_ONLY_WHY, useListenOnly, useMicSilentReason, useMicrophoneAskable } from "./microphone-facts";
import { useMicSilentLook } from "../../lib/mic-silent-look";

/* What keeps the agents from hearing the person, said as the room says its notices (operator, 2026-12-01, option A): a
 * warning Alert at the top of the room's content (App.tsx .room-notices), no longer a note floating over the call bar.
 * - Listening only: the microphone is not allowed here; the call is joined anyway. Its words describe the call button
 *   (`aria-describedby`, LISTEN_ONLY_WHY), and stay in the page, hidden, while the notice is not shown (put away, or
 *   paused), so the button keeps saying why.
 * - Silent: the microphone gives no sound though the person has not muted it (another app holds it). Not said while
 *   listening only, which is the reason already. The microphone's button says it too, and wears the warning. How it is said
 *   is an open A/B (V10, lib/mic-silent-look.ts): A ("alert", today) this notice; B ("button") no notice, the mark and the way
 *   to another microphone on the microphone itself (CallIndicators, AudioDevices), and here only its words, out of sight,
 *   in the same polite region: read out once, as it starts.
 * Each offers one action and a ×. Listening only: Allow microphone, which opens Settings › Permissions (not offered where
 * this device has no microphone permission to allow, so no such page). Silent: Choose microphone, which opens Settings ›
 * Call, its microphone's picker in view and focused (another device may give sound; operator, 2026-12-01, T34), on every
 * device. Put away, it stays away while what it says stays true; the next time it becomes true it is said again. The fact
 * decides, not which state of the microphone makes it true: refused, then found missing, is still listening only, still
 * away. `paused`: while the call's space waits on something else (no machine, the voice not ready), nothing is said, and
 * what was put away stays put away. Each is a polite region in the page from the first paint, so what arrives in it later
 * is read out. */

/** Put away until `fact` stops being true: the next time it is, it is said again. */
function useDismissed(fact: boolean) {
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => { if (!fact) setDismissed(false); }, [fact]);
  return [dismissed, () => setDismissed(true)] as const;
}

/** Opens Settings at Permissions, where the microphone is allowed (Settings opened from anywhere: open-settings.ts). */
function AllowMicrophone() {
  const t = translator();
  const store = useContext(RoomStoreContext);
  return <Button variant="secondary" size="sm" onClick={() => openSettings({ section: "permissions" }, store)}>
    <AllowIcon />{t("call.allowMicrophone")}
  </Button>;
}

/** Opens Settings at Call, its microphone's picker in view and focused, to choose one that gives sound. */
function ChooseMicrophone() {
  const t = translator();
  const store = useContext(RoomStoreContext);
  return <Button variant="secondary" size="sm" onClick={() => openSettings({ section: "call", focus: MICROPHONE_PICKER }, store)}>
    <MicrophoneIcon />{t("call.chooseMicrophone")}
  </Button>;
}

export function MicrophoneNotices({ paused = false }: { paused?: boolean }) {
  const t = translator();
  const listenOnly = useListenOnly();
  const silent = useMicSilentReason();
  const askable = useMicrophoneAskable();
  const silentFact = !!silent;
  const silentLook = useMicSilentLook();
  const [listenOnlyPut, putListenOnly] = useDismissed(listenOnly);
  const [silentPut, putSilent] = useDismissed(silentFact);
  const why = t("call.listenOnly");
  const allow = askable ? <AllowMicrophone /> : undefined;
  return <>
    <div role="status">
      {listenOnly && (!listenOnlyPut && !paused
        ? <Alert tone="warning" className="listen-only-notice" title={<span id={LISTEN_ONLY_WHY}>{why}</span>} action={allow} onDismiss={putListenOnly} />
        : <span id={LISTEN_ONLY_WHY} hidden>{why}</span>)}
    </div>
    <div role="status">
      {silentFact && !paused && (silentLook === "button"
        ? <span className="sr-only mic-silent-said">{silent}</span>
        : !silentPut && <Alert tone="warning" className="mic-silent-notice" title={silent} action={<ChooseMicrophone />} onDismiss={putSilent} />)}
    </div>
  </>;
}
