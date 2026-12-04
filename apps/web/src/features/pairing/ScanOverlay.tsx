import { Button, ViewfinderDialog } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";

/* The viewfinder of a pairing-code scan (`host.codeScanner`, the mobile app's camera, drawn behind the page): the module's
 * ViewfinderDialog with the pairing's words, and nothing else by the window (decided, operator 2026-12-04). While the camera
 * shows, the page is see-through and everything but the viewfinder's layer is hidden, so what is seen is the camera, the window
 * to aim at and Cancel (secondary, words alone). The phone's back gesture is not a dialog `cancel` (the app navigates the web
 * view back or sends itself to the background): leaving the screen is PairMachine's to handle, by cancelling the scan when it
 * unmounts. */

/** On the whole screen: a modal of its own, open while a scan lasts. */
export function ScanOverlay({ onCancel }: { onCancel: () => void }) {
  const t = translator();
  return (
    <ViewfinderDialog className="scan-overlay" title={t("pairing.scanTitle")} hint={t("pairing.scanHint")} onCancel={onCancel}
      actions={<Button variant="secondary" autoFocus onClick={onCancel}>{t("pairing.scanCancel")}</Button>} />
  );
}
