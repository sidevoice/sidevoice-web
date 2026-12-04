import { createContext, useContext } from "react";

/* What a RadioGroup tells the items it holds, and only that (RadioGroup.tsx): the chosen value, how to choose another, and
 * whether the whole group is disabled. Not a component, and not out of the module: Radio reads it, and a ChoiceCard given a
 * `value` (Card.tsx). */
export type RadioGroupState = { value: string | undefined; select(value: string): void; disabled: boolean };

export const RadioGroupContext = createContext<RadioGroupState | null>(null);

/** The group an item with a `value` is in: whether that value is the chosen one, how to choose it, and whether the group is
 *  disabled. Null outside a group, or for an item with no `value` (a ChoiceCard that keeps its own `selected`). */
export function useRadioItem(value: string | undefined) {
  const group = useContext(RadioGroupContext);
  if (value === undefined || !group) return null;
  return { checked: group.value === value, select: () => group.select(value), disabled: group.disabled };
}

/** Whether the group this item is in is disabled as a whole: every item, a ChoiceCard that keeps its own `selected` too. */
export function useRadioGroupDisabled() {
  return useContext(RadioGroupContext)?.disabled ?? false;
}
