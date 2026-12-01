import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/* One thing's faces in one place — Play and Stop, Try and Stop, Copy and Copied — all drawn on top of each other: the one
 * shown in focus, the others faded out, blurred and a little smaller (an icon) or a little lower (words). A change
 * crossfades them, so the eye follows one turning into the next instead of a swap (operator, 2026-11-30: motion the eye
 * can follow). It is the one way an icon or a label changes in place (T39): a component that toggles its icon or its words
 * draws them here, never its own crossfade. The place is as large as the largest face, so nothing beside it moves — a
 * button keeps its width whichever word it says. Only the face shown is heard: the others are hidden from assistive
 * technology. Reduced motion: a fade alone; a page that holds still: no blur, no scale, no turn. Look and motion:
 * styles/components.css (".ui-swap"). */

type Faces<K extends string> = { [face in K]: ReactNode };

/** How an icon's faces travel as they trade places:
 *  - `scale` (default): different drawings — the one shown grows in from smaller as the other blurs out (Copy → Copied);
 *  - `rotate`: a toggle that turns (Play ↔ Pause, Play ↔ Stop) — two faces turn a quarter as they cross, back the way they
 *    came on the way back, so the icon reads as one thing turning; pressed, it winds a little against the turn to come (a
 *    face between others winds as the first does);
 *  - `fade`: one drawing with or without a part (an eye and its slash, a panel and its chevron) — no scale and no blur, so
 *    the lines both faces share hold still and only what differs comes or goes. */
export type IconSwapMotion = "scale" | "rotate" | "fade";

function Swap<K extends string>({ kind, show, faces, motion = "scale", className }: { kind: "icon" | "text"; show: NoInfer<K>; faces: Faces<K>; motion?: IconSwapMotion; className?: string }) {
  const keys = Object.keys(faces) as K[];
  const at = keys.indexOf(show);
  const turns = motion === "rotate";
  return (
    <span className={cn("ui-swap", `ui-swap--${kind}`, motion !== "scale" && `ui-swap--${motion}`, className)} data-show={show}
      data-wind={turns ? (at === keys.length - 1 ? "back" : "on") : undefined}>
      {keys.map((face, index) => (
        <span key={face} className="ui-swap-face" data-face={face} data-shown={face === show || undefined} aria-hidden={face !== show || undefined}
          data-side={turns && index !== at ? (index < at ? "before" : "after") : undefined}>
          {faces[face]}
        </span>
      ))}
    </span>
  );
}

/** Icons that trade places (Play → Stop): the one shown sharpens in as the other blurs out, by `motion` (IconSwapMotion;
 *  `scale` unless the toggle turns or the faces are one drawing). In a Button it leads the label as an icon does. */
export function IconSwap<K extends string>(props: { show: NoInfer<K>; faces: Faces<K>; motion?: IconSwapMotion; className?: string }) {
  return <Swap kind="icon" {...props} />;
}

/** Words that trade places (Try → Stop): the one shown rises and sharpens in; the room is the widest word's. */
export function TextSwap<K extends string>(props: { show: NoInfer<K>; faces: Faces<K>; className?: string }) {
  return <Swap kind="text" {...props} />;
}
