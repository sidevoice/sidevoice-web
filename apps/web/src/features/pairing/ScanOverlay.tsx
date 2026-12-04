import type { ReactNode } from "react";
import { Button, Viewfinder, ViewfinderDialog, type ViewfinderState } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { SIDEVOICE_MASCOT } from "../avatar/avatar-spec";
import { useAvatarState } from "../avatar/avatar-state";
import { CharacterAvatar } from "../avatar/CharacterAvatar";

/* The viewfinder of a pairing-code scan (`host.codeScanner`, the mobile app's camera, drawn behind the page): the module's
 * Viewfinder with the pairing's words and the Sidevoice mascot waiting by the window. While the camera shows, the page is
 * see-through and everything but the viewfinder's layer is hidden (the Viewfinder's `data-see-through`), so what is seen is
 * the camera, the window to aim at and Cancel (secondary, words alone). The phone's back gesture is not a dialog `cancel` (the
 * app navigates the web view back or sends itself to the background): leaving the screen is PairMachine's to handle, by
 * cancelling the scan when it unmounts. */

/** The Sidevoice mascot, idle (it blinks): what waits by the window. */
export function ScanMascot() {
  const avatar = useAvatarState(SIDEVOICE_MASCOT, "idle");
  return <span className="scan-mascot"><CharacterAvatar spec={SIDEVOICE_MASCOT} state={avatar} size="small" /></span>;
}

/** On the whole screen (every place of Scan but "scan first"): a modal of its own, open while a scan lasts. */
export function ScanOverlay({ onCancel }: { onCancel: () => void }) {
  const t = translator();
  return (
    <ViewfinderDialog className="scan-overlay" title={t("pairing.scanTitle")} hint={t("pairing.scanHint")} mark={<ScanMascot />} onCancel={onCancel}
      actions={<Button variant="secondary" autoFocus onClick={onCancel}>{t("pairing.scanCancel")}</Button>} />
  );
}

/** "Scan first" (VARIANTS `pairingScan` = `scanFirst`): the viewfinder inside the card itself. At rest, the berenjena card with
 *  the mascot in its lens and the way to start (`start`); scanning, the card's window opens on the camera (the module's layer at
 *  the card's place: the rest of the page out of reach), Cancel ends it as Escape does, and `alternative` (Type the code) beside
 *  it; after a scan, found or error in its window (the words are the field's, under it). */
export function ScanInCard({ state, start, alternative, onCancel }: { state: ViewfinderState; start: ReactNode; alternative?: ReactNode; onCancel: () => void }) {
  const t = translator();
  return (
    <Viewfinder surround="card" className="scan-card" state={state} label={t("pairing.scanTitle")} hint={t("pairing.scanHint")} mark={<ScanMascot />}
      onCancel={onCancel} actions={state === "scanning" ? <><Button variant="secondary" autoFocus onClick={onCancel}>{t("pairing.scanCancel")}</Button>{alternative}</> : start} />
  );
}
