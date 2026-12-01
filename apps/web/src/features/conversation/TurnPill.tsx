import type { ComponentPropsWithRef, ReactNode } from "react";
import { Pill } from "../../components/ui/Pill";
import { TurnMicIcon } from "../../components/ui/Icons";
import { VoiceBars } from "./VoiceBars";
import "./turn-pill.css";

/* The person's open turn as a pill, one component wherever it shows: under the creature on the stage (PersonTurn), in the
 * transcript (LiveRows) and on the floating card's avatar and pip formats (the stage's pill again). A change here is a change
 * everywhere.
 *
 * Its bars are the VoiceBars mark: five, in the brand mark's shape at rest, following the voice while the person speaks and blinking
 * while it is transcribed (no word: a screen reader is told by the one TurnAnnouncer, and the bars are an image). */

export type TurnPillProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  phase: "listening" | "transcribing";
  /** A type step (Pill): the stage's, or the transcript's. */
  size?: "inline" | "stage";
  /** The microphone's level now, 0 to 1 (a voice try, say); by default the call's own. */
  level?: () => number;
  /** Unmoving bars (a copy that is only measured). */
  frozen?: boolean;
  /** The × that takes the turn back, if it can be (CancelTurn, the one on every place). */
  action?: ReactNode;
  /** Things that draw nothing (the stage's announcer). */
  children?: ReactNode;
};

/** The microphone and the five bars while they speak, the five bars alone, blinking, while it is transcribed. */
export function TurnPill({ phase, size, level, frozen = false, action, children, className, ...rest }: TurnPillProps) {
  return (
    <Pill {...rest} size={size} className={className ? `turn-pill ${className}` : "turn-pill"} data-phase={phase} translate="no" action={action}
      lead={<>{phase === "listening" && <TurnMicIcon className="turn-mic" />}<VoiceBars variant="mark" phase={phase} level={level} live={!frozen} /></>}>
      {children}
    </Pill>
  );
}
