import { useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { OpenPageIcon } from "../icons/Icons";
import { scrollFade } from "../lib/scroll-fade";

/** A menu's rows in its surface: they scroll, ending in a fade, once the room beside the trigger is too short. */
export function MenuRows({ children }: { children: ReactNode }) {
  return <div className="ui-menu-scroll" ref={scrollFade}>{children}</div>;
}

/** What a menu item shows: its words, and the 16px icon before them. A destructive item (`danger`) always carries its icon
 *  (Delete when it deletes something, Unlink when it breaks a connection and deletes nothing): the type asks for it. It
 *  goes last, after a separator, never first (per-component §15). */
export type MenuItemLook = { children: ReactNode } & ({ danger: true; icon: ReactNode } | { danger?: false; icon?: ReactNode });

/** An item's inside, the same in the dropdown and the context menu: [icon] label [›]. The label is one line, cut short
 *  with an ellipsis (its whole text stays its accessible name); an item with no icon in a menu where others have one keeps
 *  their label column (styles/components.css). `sub`: it opens a submenu, and says so with a chevron at its end. */
export function MenuItemBody({ icon, children, sub = false }: { icon?: ReactNode; children: ReactNode; sub?: boolean }) {
  return (
    <>
      {icon && <span className="ui-menu-item-icon" aria-hidden="true">{icon}</span>}
      <span className="ui-menu-item-label">{children}</span>
      {sub && <span className="ui-menu-item-end" aria-hidden="true"><OpenPageIcon /></span>}
    </>
  );
}

/** The handlers a wrapper hands an item (a Tooltip around it, through its trigger) that cancel the event to steer the
 *  wrapper's own Radix part: the Tooltip cancels a focus that is not the keyboard's so its bubble does not open, a click so
 *  its bubble does not close, a move while it is off. */
const WRAPPER_HANDLERS = ["onFocus", "onClick", "onPointerMove"] as const;

/** `props` with those handlers given an event of their own: what they cancel stays theirs, and the item's own Radix
 *  handlers (its highlight on focus, its choice on a click, its focus on hover) still run. */
export function ownEvents<P extends Partial<Record<(typeof WRAPPER_HANDLERS)[number], unknown>>>(props: P): P {
  const out = { ...props };
  for (const name of WRAPPER_HANDLERS) {
    const handler = props[name];
    if (typeof handler !== "function") continue;
    out[name] = ((event: SyntheticEvent) => {
      let prevented = false;
      // Everything else read through to the event itself, as it is at that moment (its currentTarget during dispatch).
      handler(Object.create(event, {
        preventDefault: { value: () => { prevented = true; } },
        isDefaultPrevented: { value: () => prevented || event.isDefaultPrevented() },
        defaultPrevented: { get: () => prevented || event.defaultPrevented },
      }));
    }) as P[typeof name];
  }
  return out;
}

/** The keys that open a submenu from its item (Radix's own, left to right). */
export const SUB_OPEN_KEYS: ReadonlySet<string> = new Set(["Enter", " ", "ArrowRight"]);

/** Whether a menu was opened from the keys rather than a pointer: read as it opens, kept until it opens again. Opened from
 *  the keys it shows and goes at once (R1 §1.5: what the keys drive many times a day does not animate). */
export function useKeyboardOpen(keys: ReadonlySet<string>) {
  const byKey = useRef(false);
  const [keyboard, setKeyboard] = useState(false);
  return {
    keyboard,
    /** Called with the open state as it changes. */
    opening: (next: boolean) => { if (next) setKeyboard(byKey.current); },
    /** On the trigger: a key, and a pointer (press or, for a submenu's item, a move). */
    onKey: (event: { key: string }) => { byKey.current = keys.has(event.key); },
    onPointer: () => { byKey.current = false; },
  };
}
