import type { ReactNode } from "react";
import { OpenPageIcon } from "./Icons";

/** What a menu item shows: its words, and the 16px icon before them. A destructive item (`danger`) always carries its icon
 *  (Delete when it deletes something, Unlink when it breaks a connection and nothing is lost): the type asks for it. It
 *  goes last, after a separator, never first (per-component §15). */
export type MenuItemLook = { children: ReactNode } & ({ danger: true; icon: ReactNode } | { danger?: false; icon?: ReactNode });

/** An item's inside, the same in the dropdown and the context menu: [icon] label [›]. The label is one line, cut short
 *  with an ellipsis (its whole text stays its accessible name); an item with no icon in a menu where others have one keeps
 *  their label column (ui.css). `sub`: it opens a submenu, and says so with a chevron at its end. */
export function MenuItemBody({ icon, children, sub = false }: { icon?: ReactNode; children: ReactNode; sub?: boolean }) {
  return (
    <>
      {icon && <span className="ui-menu-item-icon" aria-hidden="true">{icon}</span>}
      <span className="ui-menu-item-label">{children}</span>
      {sub && <span className="ui-menu-item-end" aria-hidden="true"><OpenPageIcon /></span>}
    </>
  );
}
