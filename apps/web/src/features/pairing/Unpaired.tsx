import { useEffect, useState, type CSSProperties, type Ref } from "react";
import { Alert, Button } from "@sidevoice/ui/primitives";
import { LinkIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { useUnpairedLook } from "../../lib/unpaired-look";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { SIDEVOICE_MASCOT, avatarTone } from "../avatar/avatar-spec";
import { stillAvatar } from "../avatar/avatar-state";

/* "This device is not paired with any machine. Pair it to join." (session.reach.unpaired): where the call's space shows the
 * call though this device has no pairing at all — the desktop app with this computer's service there and no pairing with it
 * yet; a device with nothing at all to show has the no-machine screen instead (App.tsx). Today the join's line over the call
 * bar says it, before any tap, with nothing to press (JoinStatus). How the room says it is an open decision (V11,
 * lib/unpaired-look.ts), and these are its two options; whichever is on, the join's line leaves the sentence to it:
 *   A (`alert`) — UnpairedNotice: an inline warning Alert in the room's notices, Pair a machine its action and a ×; put away,
 *                 it stays away while the device stays unpaired, and comes back the next time it is (as the room's other
 *                 notices). In a polite region in the page from the first paint, so it is read out as it comes.
 *   B (`stage`) — UnpairedStage: the call's stage becomes the state, in place of its empty "choose a conversation": Sidevoice's
 *                 own creature resting, the sentence under it, and a primary Pair a machine. The join's line keeps saying it to
 *                 assistive tech only, so it is read out as it comes, as today.
 * Pair a machine opens the pairing dialog (the runtime's `openPairing`), as every other way to pair does. */

/** The sentence, while this device has no pairing and the join's line would say so (before any tap, no call); else null. */
export function useUnpaired(): string | null {
  return useRoomStore((state) => (state.join?.unpaired ? state.join.text : null));
}

const pair = () => window.sidevoiceActions?.openPairing();

/** A: in the room's notices. `paused`: while the call's space waits on something else, nothing is said (as the microphone's
 *  notices), and what was put away stays put away. */
export function UnpairedNotice({ paused = false }: { paused?: boolean }) {
  const t = translator();
  const unpaired = useUnpaired();
  const look = useUnpairedLook();
  const [put, setPut] = useState(false);
  useEffect(() => { if (!unpaired) setPut(false); }, [unpaired]);
  // Only option A has a region here (the app puts its look on the page before anything draws, so it is there from the first paint).
  if (look !== "alert") return null;
  return <div role="status">
    {unpaired && !put && !paused && <Alert tone="warning" className="unpaired-notice" title={unpaired} onDismiss={() => setPut(true)}
      action={<Button variant="secondary" size="sm" onClick={pair}><LinkIcon />{t("call.pairMachine")}</Button>} />}
  </div>;
}

/** Sidevoice's own creature, resting: no conversation's agent is there to stand on the stage. */
const RESTING = stillAvatar("idle");
const MASCOT_TONE = avatarTone("#c9b6ec") as CSSProperties;

/** B: the stage as the state. `ref`: the room's stage, for the desktop's floating card to stay away while it shows. */
export function UnpairedStage({ text, ref }: { text: string; ref?: Ref<HTMLDivElement> }) {
  const t = translator();
  return <div ref={ref} className="stage-tile stage-unpaired" style={MASCOT_TONE}>
    <CharacterAvatar className="stage-unpaired-figure" spec={SIDEVOICE_MASCOT} state={RESTING} size="stage" />
    <div className="stage-unpaired-words">{text}</div>
    <Button variant="primary" onClick={pair}><LinkIcon />{t("call.pairMachine")}</Button>
  </div>;
}
