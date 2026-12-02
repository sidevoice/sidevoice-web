import type { CSSProperties, Ref } from "react";
import { Button } from "@sidevoice/ui/primitives";
import { LinkIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { AGENT_TO_COME, avatarFor, avatarTone } from "../avatar/avatar-spec";
import { avatarColor } from "../avatar/bicho-draw";
import { stillAvatar } from "../avatar/avatar-state";

/* "This device is not paired with any machine. Pair it to join." (session.reach.unpaired): where the call's space shows the
 * call though this device has no pairing at all — the desktop app with this computer's service there and no pairing with it
 * yet; a device with nothing at all to show has the no-machine screen instead (App.tsx). The call's stage itself is that state
 * (decided, V11 B, operator 2026-12-02), in place of whatever it would show: a creature at rest, the sentence under it, and a
 * primary Pair a machine, which opens the pairing dialog (the runtime's `openPairing`), as every other way to pair does. The
 * join's line over the call bar keeps saying the sentence to assistive tech only (JoinStatus), so it is read out as it comes. */

/** The sentence, while this device has no pairing and the join's line would say so (before any tap, no call); else null. */
export function useUnpaired(): string | null {
  return useRoomStore((state) => (state.join?.unpaired ? state.join.text : null));
}

/** The conversation whose agent stands on the unpaired stage: the one the stage would show, else the call's, else the first
 *  the room lists; null when it lists none. */
function useRoomAgent(): string | null {
  return useRoomStore((state) => state.session.viewed ?? state.session.selected ?? state.participants[0]?.threadId ?? null);
}

const pair = () => window.sidevoiceActions?.openPairing();

/** At rest: nothing is going on with it while this device can reach no machine. */
const RESTING = stillAvatar("idle");

/** The stage as the state. The figure is a creature exactly as the room draws an agent's (CharacterAvatar, a still face drawn
 *  sharp at its box's size): the room's agent's when it lists a conversation (useRoomAgent), else the agent to come
 *  (AGENT_TO_COME, the same one the New conversation panel waits with); the tile takes its colour, as the stage takes its
 *  agent's. `ref`: the room's stage, for the desktop's floating card to stay away while it shows. */
export function UnpairedStage({ text, ref }: { text: string; ref?: Ref<HTMLDivElement> }) {
  const t = translator();
  const agent = useRoomAgent();
  const spec = agent ? avatarFor(agent) : AGENT_TO_COME;
  return <div ref={ref} className="stage-tile stage-unpaired" style={avatarTone(avatarColor(spec)) as CSSProperties}>
    <span className="stage-unpaired-figure" aria-hidden="true">
      <CharacterAvatar spec={spec} state={RESTING} size="small" mouth="still" liveFace />
    </span>
    <div className="stage-unpaired-words">{text}</div>
    <Button variant="primary" onClick={pair}><LinkIcon />{t("call.pairMachine")}</Button>
  </div>;
}
