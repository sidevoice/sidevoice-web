import { useContext, useEffect, useState } from "react";
import { Alert, Button } from "@sidevoice/ui/primitives";
import { MicrophoneIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { RoomStoreContext } from "../../state/room-store";
import { openSettings } from "../settings/open-settings";
import { LISTEN_ONLY_WHY, useListenOnly, useMicSilent } from "./CallIndicators";

/* What keeps the agents from hearing the person, said as the room says its notices (operator, 2026-12-01, option A): a
 * warning Alert at the top of the room's content (App.tsx .room-notices), no longer a note floating over the call bar.
 * - Listening only: the microphone is not allowed here; the call is joined anyway. Its words describe the call button
 *   (`aria-describedby`), and stay in the page, hidden, once it is put away, so the button keeps saying why.
 * - Silent: the microphone gives no sound though the person has not muted it (another app holds it). Not said while
 *   listening only, which is the reason already. The microphone's button says it too, and wears the warning.
 * Each offers one action, Allow microphone, which opens Settings › Permissions, and a ×. Put away, it stays away while
 * what it says stays true; the next time it becomes true it is said again (the room's notices, as LocalHostBanner). Each
 * is a polite region in the page from the first paint, so what arrives in it later is read out. */

/** Put away until `shown` stops being true: the next time it is, it is said again. */
function useDismissed(shown: boolean) {
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => { if (!shown) setDismissed(false); }, [shown]);
  return [dismissed, () => setDismissed(true)] as const;
}

/** Opens Settings at Permissions, where the microphone is allowed (Settings opened from anywhere: open-settings.ts). */
function AllowMicrophone() {
  const t = translator();
  const store = useContext(RoomStoreContext);
  return <Button variant="secondary" size="sm" onClick={() => openSettings({ section: "permissions" }, store)}>
    <MicrophoneIcon />{t("call.allowMicrophone")}
  </Button>;
}

export function MicrophoneNotices() {
  const t = translator();
  const listenOnly = useListenOnly();
  const silent = useMicSilent();
  const silentShown = !!silent && !listenOnly;
  const [listenOnlyPut, putListenOnly] = useDismissed(listenOnly);
  const [silentPut, putSilent] = useDismissed(silentShown);
  const why = t("call.listenOnly");
  return <>
    <div role="status">
      {listenOnly && (listenOnlyPut
        ? <span id={LISTEN_ONLY_WHY} hidden>{why}</span>
        : <Alert tone="warning" className="listen-only-notice" title={<span id={LISTEN_ONLY_WHY}>{why}</span>} action={<AllowMicrophone />} onDismiss={putListenOnly} />)}
    </div>
    <div role="status">
      {silentShown && !silentPut && <Alert tone="warning" className="mic-silent-notice" title={silent} action={<AllowMicrophone />} onDismiss={putSilent} />}
    </div>
  </>;
}
