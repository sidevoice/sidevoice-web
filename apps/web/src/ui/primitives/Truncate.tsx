import { cloneElement, useCallback, useEffect, useLayoutEffect, useState, type ReactElement, type Ref } from "react";
import { Tooltip, useTooltipsOff } from "./Tooltip";
import { CONTROL, isCut, watchSize } from "./cut";

type Cut = { text: string; nested: boolean } | null;
type Child = ReactElement<{ tabIndex?: number; ref?: Ref<HTMLElement> }>;

/** Gives `node` to `ref`; what a callback ref hands back (React 19's cleanup) is returned, to be called in its place. */
function assign(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): (() => void) | void {
  if (typeof ref === "function") return ref(node) as (() => void) | void;
  if (ref) (ref as { current: HTMLElement | null }).current = node;
}

/* One line of text that its own CSS cuts short with an ellipsis (a name in a narrow column, a long model in a recap): while
 * it is cut, its whole text in a Tooltip, which is Badge's rule for any text (never a native \`title\`: one tooltip in the
 * app). Cut short on its own, it is reachable by keyboard for its tooltip (not where tooltips are off); inside a control (a button, a link) the control
 * keeps the press and the focus. It is the same element cut or not (the Tooltip stays, turned on and off), so nothing is
 * drawn again as it crosses the line; a screen reader reads the text whole anyway, for it is all there. `text`: what the
 * tooltip says, where it is more than the element's own words (a value and its detail). */
export function Truncate({ children, text }: { children: Child; text?: string }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [cut, setCut] = useState<Cut>(null);
  const own = children.props.ref;
  // Kept while it unmounts (a node of null is ignored): the same element set again is no new state, so no render. The
  // child's own ref is given the node, and on its way out its cleanup (React 19), or null.
  const ref = useCallback((node: HTMLElement | null) => {
    if (node) setElement(node);
    const cleanup = assign(own, node);
    return () => { if (typeof cleanup === "function") cleanup(); else assign(own, null); };
  }, [own]);
  // What it says is read as it is measured, from the words it shows now (or `text`), never from a render before.
  const update = useCallback(() => {
    const next: Cut = element && isCut(element) ? { text: text ?? element.textContent?.trim() ?? "", nested: !!element.parentElement?.closest(CONTROL) } : null;
    setCut((previous) => (previous?.text === next?.text && previous?.nested === next?.nested ? previous : next));
  }, [element, text]);
  // As it is drawn and its words change; then whenever its box changes size (its row, the window).
  useLayoutEffect(() => update(), [update, children, text]);
  useEffect(() => (element ? watchSize(element, update) : undefined), [element, update]);
  const off = useTooltipsOff();
  const reachable = !!cut && !cut.nested && !off && children.props.tabIndex === undefined;
  return <Tooltip content={cut?.text} enabled={!!cut} action={!cut || cut.nested}>
    {cloneElement(children, { ref, tabIndex: reachable ? 0 : children.props.tabIndex, "data-cut": cut ? "" : undefined } as Record<string, unknown>)}
  </Tooltip>;
}
