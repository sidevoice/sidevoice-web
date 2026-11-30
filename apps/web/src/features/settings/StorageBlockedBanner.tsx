import { useState } from "react";
import { Alert } from "../../components/ui/Alert";
import { useRoomStore } from "../../state/room-store";
import { translator } from "../../i18n/translator";

/* What a browser that blocks this page's site data costs, said once at the top of the room's content (App.tsx's notices):
 * no pairing survives a reload, and the call's voice cannot start. Shown only while the probe at start found the page's
 * storage refused. Its × puts it away for as long as this page is open: the cause is still there, so the next start says it
 * again. */
export function StorageBlockedBanner() {
  const t = translator();
  const blocked = useRoomStore((state) => state.facts.storageBlocked);
  const [dismissed, setDismissed] = useState(false);
  if (!blocked || dismissed) return null;
  return <Alert as="aside" className="storage-blocked-banner" id="storage-blocked" tone="warning" live title={t("storage.blockedTitle")}
    onDismiss={() => setDismissed(true)}>{t("storage.blocked")}</Alert>;
}
