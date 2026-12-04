import { useEffect, useState } from "react";
import { Spinner, SPINNER_AFTER_MS } from "@sidevoice/ui/primitives";

/* The spinner on the avatar of the row the call is moving to (room.css `.sidebar-switching`). Drawn only once the move has
 * lasted SPINNER_AFTER_MS, so a quick switch flashes nothing; until then it is not in the page at all. A spinner drawn at
 * once and kept transparent for those 150ms would turn where nobody sees it, through the whole of a quick switch
 * (e2e/motion-guard.spec.mjs, "invisible"). Mounted while the move lasts; gone with it. */
export function SwitchingSpinner() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), SPINNER_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return shown ? <Spinner className="sidebar-switching" /> : null;
}
