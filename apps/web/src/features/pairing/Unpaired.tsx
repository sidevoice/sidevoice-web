import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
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

/** Whether the figure has a box: the room keeps the stage in the page, hidden, while the call's space waits on something else
 *  (the no-machine screen, the voice models), and the setup can hide the whole room; a creature there would load the creature's
 *  code and hold a drawing stage for nobody. Its box observer says when that changes. */
function useHasBox(element: { current: HTMLElement | null }): boolean {
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => {
    const figure = element.current;
    if (!figure) return;
    const read = () => { const box = figure.getBoundingClientRect(); setShown(box.width > 0 && box.height > 0); };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(figure);
    return () => observer.disconnect();
  }, [element]);
  return shown;
}

/** The stage as the state. The figure is a creature exactly as the room draws an agent's (CharacterAvatar, a still face drawn
 *  sharp at its box's size): the room's agent's when it lists a conversation (useRoomAgent), else the agent to come
 *  (AGENT_TO_COME, the same one the New conversation panel waits with); the tile takes its colour, as the stage takes its
 *  agent's; drawn only while it is shown (useHasBox). `ref`: the room's stage, for the desktop's floating card to stay away
 *  while it shows. `children`: what else the room lays on its tile (a phone's transcript button, in its corner). `action`: its Pair
 *  button (none on the desktop floating card's picture of the stage, which draws this tile with no conversation: pairing is the room's). */
export function UnpairedStage({ text, ref, action = true, children }: { text: string; ref?: Ref<HTMLDivElement>; action?: boolean; children?: ReactNode }) {
  const t = translator();
  const agent = useRoomAgent();
  const spec = agent ? avatarFor(agent) : AGENT_TO_COME;
  const figure = useRef<HTMLSpanElement>(null);
  const shown = useHasBox(figure);
  return <div ref={ref} className="stage-tile stage-unpaired" style={avatarTone(avatarColor(spec)) as CSSProperties}>
    <span ref={figure} className="stage-unpaired-figure" aria-hidden="true">
      {shown && <CharacterAvatar spec={spec} state={RESTING} size="small" mouth="still" liveFace />}
    </span>
    <div className="stage-unpaired-words">{text}</div>
    {action && <Button variant="primary" onClick={pair}><LinkIcon />{t("call.pairMachine")}</Button>}
    {children}
  </div>;
}
