import type { ComponentPropsWithRef, ReactNode } from "react";
import { IconSwap } from "@sidevoice/ui/primitives";
import { TranscriptLinesIcon, TurnMicIcon } from "@sidevoice/ui/icons";
import { VoiceBars } from "./VoiceBars";
import "./turn-pill.css";

/* The person's open turn as a pill, one component wherever it shows: under the creature on the stage (PersonTurn), in the
 * transcript (LiveRows) and on the floating card's avatar and pip formats (the stage's pill again). A change here is a change
 * everywhere. It was a primitive (Pill) with one user; folded in here (T8b), it is the voice turn's own capsule.
 *
 * In a row: a glyph, the five bars, then the caller's × at the end. The glyph is the microphone while they speak and the
 * transcript's lines while it is transcribed: one place, the two crossfading (IconSwap), so the pill never changes width
 * and the eye sees the voice turn into text. The bars are the VoiceBars mark: five, in the brand mark's shape, blinking while it is
 * transcribed (no word: a screen reader is told by the one TurnAnnouncer, and the bars are an image). While the person speaks
 * they follow their real voice wherever the pill shows — the room's stage, the transcript, the floating card and the
 * transcript's own window — read from the call's microphone (operator, 2026-12-09: the same pill everywhere, its bars moving
 * with the voice as before; this replaces the still bars of 2026-12-03). Given a level of its own (`level`: a voice try, the
 * catalogue) they follow that instead.
 *
 * Its look (turn-pill.css): it wears the person's colour, their bubble's soft fill and inner light, as what it becomes once
 * sent; listening, a live accent edge (3:1) and the microphone in the accent's ink; transcribing, the bubble's calmer edge and
 * the lines in the muted ink. The surface is drawn by the place that holds it (the transcript's bubble, the stage's card),
 * from the pill's --turn-* properties; its size is a step of that place's type, in `em`. */

export type TurnPillProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  phase: "listening" | "transcribing";
  /** A level to follow, 0 to 1 (a voice try, the catalogue); none in a call, where the bars read the call's microphone. */
  level?: () => number;
  /** Unmoving bars even with a level (a copy that is only measured). */
  frozen?: boolean;
  /** A type step: the stage's (a share of the stage's person type), or the transcript's (13px). */
  size?: "inline" | "stage";
  /** The × that takes the turn back, if it can be (CancelTurn, the one on every place). */
  action?: ReactNode;
  /** What the place adds: things that draw nothing (the stage's announcer). */
  children?: ReactNode;
};

/** The microphone and the five bars following the voice, while they speak; the transcript's lines and the five bars, blinking,
 *  while it is transcribed. */
export function TurnPill({ phase, size = "inline", level, frozen = false, action, children, className, ...rest }: TurnPillProps) {
  return (
    <div {...rest} className={className ? `turn-pill ${className}` : "turn-pill"} data-size={size} data-phase={phase} data-action={action ? "" : undefined} translate="no">
      <span className="turn-pill-lead">
        <IconSwap className="turn-glyph" show={phase} faces={{ listening: <TurnMicIcon className="turn-mic" />, transcribing: <TranscriptLinesIcon className="turn-lines" /> }} />
        <VoiceBars variant="mark" phase={phase} level={level} live={!frozen} />
      </span>
      {children}
      {action}
    </div>
  );
}
