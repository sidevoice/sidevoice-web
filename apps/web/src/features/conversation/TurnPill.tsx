import { useLayoutEffect, useRef, type ComponentPropsWithRef, type ReactNode, type Ref } from "react";
import { cn } from "@sidevoice/ui";
import { Bubble } from "./Bubble";
import { TurnMark } from "./TurnMark";
import { dropTurns, leaveTurn } from "./turn-handover";
import "./turn-pill.css";

/* The person's open turn as a pill, one component wherever it shows: under the creature on the stage (PersonTurn), in the
 * transcript (LiveRows) and on the floating card (the stage's pill again). A change here is a change everywhere.
 *
 * In a row: their voice (TurnMark), then the caller's × at the end. The voice's lines follow them while they speak, and lie down as
 * lines of text while it is written (no word: a screen reader is told by the one TurnAnnouncer, and the drawing is an image). The
 * two take the same room, so the pill never changes width. When their message comes, the pill hands over its place and its lines to
 * it (turn-handover.ts), and what they said grows out of the pill. Given a level of its own (`level`: a voice try, the catalogue)
 * the lines follow that instead of the call's microphone.
 *
 * It is the person's bubble (Bubble) their message will be, its drawing in the accent's ink; in the room's captions, which stand on the
 * page, that drawing alone (`bare`). Its size is a step of the place's type (turn-pill.css). */

export type TurnPillProps = Omit<ComponentPropsWithRef<"div">, "children" | "ref"> & {
  phase: "listening" | "transcribing";
  /** A level to follow, 0 to 1 (a voice try, the catalogue); none in a call, where the lines read the call's microphone. */
  level?: () => number;
  /** Unmoving even with a level (a copy that is only measured). */
  frozen?: boolean;
  /** A type step: the stage's (a share of the stage's person type), or the transcript's (13px). */
  size?: "inline" | "stage";
  /** With no box round it: what is said there stands on the page. */
  bare?: boolean;
  /** The × that takes the turn back (CancelTurn, the one on every place); `false` while it cannot be, which keeps its room, so
   *  nothing moves as it comes and goes. Not given: a pill with no × at all. */
  action?: ReactNode;
  /** What the place adds: things that draw nothing (the stage's announcer). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  "data-leaving"?: boolean;
};

export function TurnPill({ phase, size = "inline", bare = false, level, frozen = false, action, children, className, ref, ...rest }: TurnPillProps) {
  const pill = useRef<HTMLDivElement | null>(null);
  // As it goes (its message came, or nothing was heard), it leaves its place and its lines to what comes there.
  // Open, it is the only one: no copy of the one before is left.
  useLayoutEffect(() => {
    const node = pill.current;
    if (frozen || !node) return;
    dropTurns();
    return () => leaveTurn(node);
  }, [frozen]);
  const own = { ...rest, ref: (node: HTMLDivElement | null) => { pill.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; },
    className: cn("turn-pill", className), "data-size": size, "data-phase": phase, "data-action": action === undefined ? undefined : "", translate: "no" as const };
  const inside = <>
    <TurnMark phase={phase} level={level} frozen={frozen} quiet={!!rest["data-leaving"]} />
    {children}
    {action === undefined ? null : action || <span className="turn-cancel-space" />}
  </>;
  return bare ? <div {...own}>{inside}</div> : <Bubble {...own} speaker="person">{inside}</Bubble>;
}
