import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/* One thing's faces in one place — Play and Stop, Try and Stop — all drawn on top of each other: the one shown in focus,
 * the others faded out, blurred and a little smaller (an icon) or a little lower (words). A change crossfades them, so the
 * eye follows one turning into the next instead of a swap (operator, 2026-11-30: motion the eye can follow; CopyButton's
 * Copied is the same move). The place is as large as the largest face, so nothing beside it moves — a button keeps its width
 * whichever word it says. Only the face shown is heard: the others are hidden from assistive technology. Reduced motion:
 * a fade alone; a page that holds still: no blur. Look and motion: styles/components.css (".ui-swap"). */

type Faces<K extends string> = { [face in K]: ReactNode };

function Swap<K extends string>({ kind, show, faces, className }: { kind: "icon" | "text"; show: NoInfer<K>; faces: Faces<K>; className?: string }) {
  return (
    <span className={cn("ui-swap", `ui-swap--${kind}`, className)} data-show={show}>
      {(Object.keys(faces) as K[]).map((face) => (
        <span key={face} className="ui-swap-face" data-face={face} data-shown={face === show || undefined} aria-hidden={face !== show || undefined}>
          {faces[face]}
        </span>
      ))}
    </span>
  );
}

/** Icons that trade places (Play → Stop): the one shown scales and sharpens in as the other blurs out. In a Button it leads
 *  the label as an icon does. */
export function IconSwap<K extends string>(props: { show: NoInfer<K>; faces: Faces<K>; className?: string }) {
  return <Swap kind="icon" {...props} />;
}

/** Words that trade places (Try → Stop): the one shown rises and sharpens in; the room is the widest word's. */
export function TextSwap<K extends string>(props: { show: NoInfer<K>; faces: Faces<K>; className?: string }) {
  return <Swap kind="text" {...props} />;
}
