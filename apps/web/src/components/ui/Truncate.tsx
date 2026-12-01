import { cloneElement, useCallback, useEffect, useLayoutEffect, useState, type ReactElement, type Ref } from "react";
import { Tooltip } from "./Tooltip";
import { CONTROL, isCut, watchSize } from "./cut";

type Cut = { nested: boolean } | null;
type Child = ReactElement<{ tabIndex?: number; ref?: Ref<HTMLElement> }>;

function assign(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) (ref as { current: HTMLElement | null }).current = node;
}

/* One line of text that its own CSS cuts short with an ellipsis (a name in a narrow column, a long model in a recap): while
 * it is cut, its whole text in a Tooltip, which is Badge's rule for any text (never a native \`title\`: one tooltip in the
 * app). Cut short on its own, it is reachable by keyboard for its tooltip; inside a control (a button, a link) the control
 * keeps the press and the focus. It is the same element cut or not (the Tooltip stays, turned on and off), so nothing is
 * drawn again as it crosses the line; a screen reader reads the text whole anyway, for it is all there. `text`: what the
 * tooltip says, where it is more than the element's own words (a value and its detail). */
export function Truncate({ children, text }: { children: Child; text?: string }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [cut, setCut] = useState<Cut>(null);
  const own = children.props.ref;
  // Kept while it unmounts (a node of null is ignored): the same element set again is no new state, so no render.
  const ref = useCallback((node: HTMLElement | null) => { if (node) setElement(node); assign(own, node); }, [own]);
  const update = useCallback(() => {
    const next = isCut(element) && element ? { nested: !!element.parentElement?.closest(CONTROL) } : null;
    setCut((previous) => (previous?.nested === next?.nested ? previous : next));
  }, [element]);
  // As it is drawn and its words change; then whenever its box changes size (its row, the window).
  useLayoutEffect(() => update(), [update, children, text]);
  useEffect(() => (element ? watchSize(element, update) : undefined), [element, update]);
  const whole = cut ? text ?? element?.textContent?.trim() ?? "" : undefined;
  const reachable = !!cut && !cut.nested && children.props.tabIndex === undefined;
  return <Tooltip content={whole} enabled={!!cut} action={!cut || cut.nested}>
    {cloneElement(children, { ref, tabIndex: reachable ? 0 : children.props.tabIndex, "data-cut": cut ? "" : undefined } as Record<string, unknown>)}
  </Tooltip>;
}
