import { act, fireEvent, screen } from "@testing-library/react";

const lastTip = () => {
  const tips = screen.queryAllByRole("tooltip");
  return tips.length ? tips[tips.length - 1].textContent : null;
};

/** What `element`'s tooltip says (the app's one Tooltip, never a native `title`): opened by focus, which opens it at once
 *  where jsdom counts any focus as the keyboard's, then put away by taking the focus off it. Null when it has none. */
export function tooltipOf(target: Element | null): string | null {
  if (!(target instanceof HTMLElement)) throw new Error("tooltipOf: no element");
  const element = target;
  act(() => { element.focus(); });
  const text = lastTip();
  act(() => { element.blur(); });
  return text;
}

/** What the tooltip of `element`, which takes no focus (a status mark, a time), says on hover: past its delay. It is left
 *  open (the pointer is not taken away: jsdom's pointer events carry no coordinates for Radix's way to the bubble). */
export async function hoverTooltipOf(element: HTMLElement): Promise<string | null> {
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
  return lastTip();
}
