import { IconButton } from "../primitives/IconButton";
import { ToLatestArrowIcon } from "../icons/Icons";
import { StatusDot } from "../primitives/StatusDot";
import { cn } from "../lib/cn";

export type JumpToLatestProps = {
  /** The reader is away from the newest line: it rises in. Hidden, it stays in place (no layout moves) but cannot be reached. */
  shown: boolean;
  /** Something new came while the reader was away: an accent dot on its corner. */
  fresh?: boolean;
  /** Where it goes, in a few words ("Go to the end of the log"): its accessible name and its tooltip. */
  label: string;
  onJump: () => void;
  className?: string;
};

/* The way back to the newest line of a list that grows at its foot (a composite: always an IconButton md, circle, secondary,
 * elevated, with the down arrow, and a StatusDot when something new came). It floats over the foot of the scrolling box it
 * belongs to, which must be its positioned ancestor; it rises in by translate and scale (its press is the button's own
 * transform, so the two never fight), and only fades under reduced motion. The transcript and the logs each drew their own copy
 * (T20). The dot's ring is the ground of what it floats on (`--dot-ring`). */
export function JumpToLatest({ shown, fresh = false, label, onJump, className }: JumpToLatestProps) {
  return (
    <IconButton shape="circle" variant="secondary" elevated className={cn("ui-jump-latest", className)} data-show={shown || undefined} data-new={(shown && fresh) || undefined}
      aria-hidden={!shown || undefined} tabIndex={shown ? undefined : -1} label={label} onClick={onJump}>
      <ToLatestArrowIcon />{shown && fresh && <StatusDot kind="accent" size="sm" ring className="ui-jump-latest-dot" />}
    </IconButton>
  );
}
