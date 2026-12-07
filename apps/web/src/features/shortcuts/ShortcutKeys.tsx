import type { ReactNode } from "react";
import { Keys } from "@sidevoice/ui/primitives";
import { host } from "../../host";
import { shortcutCombo, type ShortcutId } from "../../state/shortcuts";
import { useBinding } from "../../state/use-shortcuts";
import { translator, type Translate } from "../../i18n/translator";

/** A room shortcut's key caps (Keys), written with the modifier this host uses, following the shortcuts table: none when the
 *  person cleared it. */
export function ShortcutKeys({ id, t = translator() }: { id: ShortcutId; t?: Translate }) {
  useBinding(id);
  const combo = shortcutCombo(id, host().identity.shortcutModifier, t("settings.shortcuts.space"));
  return combo ? <Keys combo={combo} /> : null;
}

/** A tooltip's content: the label, then the keys that do the same, e.g. "Skip  [S]". A cleared shortcut shows no keys.
 *  `hint`: a second, lighter line under it. */
export function shortcutTip(label: ReactNode, id: ShortcutId, hint?: ReactNode): ReactNode {
  const line = <span className="shortcut-tip">{hint ? <span className="shortcut-tip-label">{label}</span> : label}<ShortcutKeys id={id} /></span>;
  return hint ? <span className="shortcut-tip-stack">{line}<span className="shortcut-tip-hint">{hint}</span></span> : line;
}
