import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from "react";
import { onVariantsChange, variantValue } from "./variants";

/* An open decision whose options draw differently, not only paint differently (the dock's devices trigger, lib/dock-devices.ts;
 * the call bar, whose components read its look too, lib/callbar.ts): the page's root carries the option as an attribute — the
 * app from its variants store (lib/variants.ts, `start`), the catalogue from its toolbar, the playground's panel through the
 * store — and the components it changes read it from there as they draw (`useLook`), following it live. A `Scope` overrides it
 * for what it holds: the catalogue's frames that show the options side by side. The first value is today's (or the default) and
 * takes the attribute away. A look that only paints differently needs none of this: its CSS reads the attribute
 * (lib/mic-silent-mark.ts). Deleted with the last decision that uses it. */

export interface RootLook<Value extends string> {
  /** The options, the default first. */
  values: readonly Value[];
  /** The attribute on the page's root. */
  attribute: string;
  /** Puts `look` on `element` (the page's root); the default takes the attribute away. */
  apply(element: HTMLElement, look: Value): void;
  /** At start: the stored variant's look on the page's root, kept in step as it changes; returns what stops that. */
  start(root?: HTMLElement): () => void;
  /** The look for what is drawing: its Scope's, else the page's root's; anything unknown, or none, is the default. */
  useLook(): Value;
  /** Draws what it holds in `look`, whatever the page's root says (side-by-side comparisons). */
  Scope(props: { look: Value; children?: ReactNode }): ReactNode;
}

/** The look `variant` (its name under `sidevoice.variants`) among `values`, carried on the root as `attribute`. */
export function rootLook<Value extends string>(variant: string, attribute: string, values: readonly Value[]): RootLook<Value> {
  const fallback = values[0];
  const known = (value: unknown): Value => (values.includes(value as Value) ? (value as Value) : fallback);
  const read = () => known(typeof document === "undefined" ? null : document.documentElement.getAttribute(attribute));
  // One observer of the root's attribute for every component that reads it, while any does.
  const listeners = new Set<() => void>();
  let observer: MutationObserver | null = null;
  const subscribe = (changed: () => void) => {
    listeners.add(changed);
    if (!observer && typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      observer = new MutationObserver(() => { for (const listener of [...listeners]) listener(); });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: [attribute] });
    }
    return () => {
      listeners.delete(changed);
      if (!listeners.size) { observer?.disconnect(); observer = null; }
    };
  };
  const Context = createContext<Value | null>(null);
  const apply = (element: HTMLElement, look: Value) => {
    if (look === fallback) element.removeAttribute(attribute);
    else element.setAttribute(attribute, look);
  };
  return {
    values,
    attribute,
    apply,
    start(root = document.documentElement) {
      const sync = () => apply(root, variantValue(variant, values));
      sync();
      return onVariantsChange(sync);
    },
    useLook() {
      const scoped = useContext(Context);
      const page = useSyncExternalStore(subscribe, read, () => fallback);
      return scoped ?? page;
    },
    Scope({ look, children }) {
      return createElement(Context.Provider, { value: look }, children);
    },
  };
}
