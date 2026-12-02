import type { ComponentPropsWithRef, ReactNode } from "react";
import { IconSwap } from "@sidevoice/ui/primitives";
import { TranscriptLinesIcon, TurnMicIcon } from "@sidevoice/ui/icons";
import { VoiceBars } from "./VoiceBars";
import { turnFollowsVoice, useLevelDisplay } from "../../lib/level-display";
import "./turn-pill.css";

/* The person's open turn as a pill, one component wherever it shows: under the creature on the stage (PersonTurn), in the
 * transcript (LiveRows) and on the floating card's avatar and pip formats (the stage's pill again). A change here is a change
 * everywhere. It was a primitive (Pill) with one user; folded in here (T8b), it is the voice turn's own capsule.
 *
 * In a row: a glyph, the five bars, then the caller's × at the end. The glyph is the microphone while they speak and the
 * transcript's lines while it is transcribed: one place, the two crossfading (IconSwap), so the pill never changes width
 * and the eye sees the voice turn into text. The bars are the VoiceBars mark: five, in the brand mark's shape at rest,
 * following the voice while the person speaks and blinking while it is transcribed (no word: a screen reader is told by the
 * one TurnAnnouncer, and the bars are an image). Where the room's call bar shows the microphone's level instead (an open decision,
 * lib/level-display.ts: "disc", "bars") they hold the mark's shape while the turn is open, so the level is drawn once; where they
 * are the one place it shows ("turn") they brighten with it where motion is reduced.
 *
 * Its look (turn-pill.css): it wears the person's colour, their bubble's soft fill and inner light, as what it becomes once
 * sent; listening, a live accent edge (3:1) and the microphone in the accent's ink; transcribing, the bubble's calmer edge and
 * the lines in the muted ink. The surface is drawn by the place that holds it (the transcript's bubble, the stage's card),
 * from the pill's --turn-* properties; its size is a step of that place's type, in `em`. */

export type TurnPillProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  phase: "listening" | "transcribing";
  /** A type step: the stage's (a share of the stage's person type), or the transcript's (13px). */
  size?: "inline" | "stage";
  /** The microphone's level now, 0 to 1 (a voice try, say); by default the call's own. */
  level?: () => number;
  /** Unmoving bars (a copy that is only measured). */
  frozen?: boolean;
  /** The × that takes the turn back, if it can be (CancelTurn, the one on every place). */
  action?: ReactNode;
  /** What the place adds: things that draw nothing (the stage's announcer), or a name the place's stylesheet sets before the
   *  glyph (the stage's lower third captions, lib/captions-look.ts). */
  children?: ReactNode;
};

/** The microphone and the five bars while they speak; the transcript's lines and the five bars, blinking, while it is transcribed. */
export function TurnPill({ phase, size = "inline", level, frozen = false, action, children, className, ...rest }: TurnPillProps) {
  const display = useLevelDisplay();
  return (
    <div {...rest} className={className ? `turn-pill ${className}` : "turn-pill"} data-size={size} data-phase={phase} data-action={action ? "" : undefined} translate="no">
      <span className="turn-pill-lead">
        <IconSwap className="turn-glyph" show={phase} faces={{ listening: <TurnMicIcon className="turn-mic" />, transcribing: <TranscriptLinesIcon className="turn-lines" /> }} />
        <VoiceBars variant="mark" phase={phase} level={level} live={!frozen && turnFollowsVoice(display)} brighten={display === "turn"} />
      </span>
      {children}
      {action}
    </div>
  );
}
