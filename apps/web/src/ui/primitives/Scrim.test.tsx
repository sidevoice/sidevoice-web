import { createRef } from "react";
import { expect, test, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { Scrim } from "./Scrim";

/* Scrim: the dimmed page behind a sheet; a press on it closes the sheet. The pointer's way only: hidden, never focused. */

test("hidden from assistive technology and out of the tab order; open, it says so; a press dismisses", () => {
  const dismissed = vi.fn();
  const ref = createRef<HTMLDivElement>();
  const { container, rerender } = render(<Scrim ref={ref} className="transcript-scrim" open={false} onDismiss={dismissed} />);
  const scrim = container.querySelector(".ui-scrim") as HTMLElement;
  expect(ref.current).toBe(scrim);
  expect(scrim).toHaveClass("transcript-scrim");
  expect(scrim).toHaveAttribute("aria-hidden", "true");
  expect(scrim).not.toHaveAttribute("tabindex");
  expect(scrim).not.toHaveAttribute("data-open");
  rerender(<Scrim ref={ref} className="transcript-scrim" open onDismiss={dismissed} />);
  // The same element, open: its fade runs from where it was.
  expect(container.querySelector(".ui-scrim")).toBe(scrim);
  expect(scrim).toHaveAttribute("data-open");
  fireEvent.pointerDown(scrim);
  fireEvent.click(scrim);
  expect(dismissed).toHaveBeenCalledTimes(1);
  // A click whose press began elsewhere (the tap that closed a menu over the sheet) is not a press of it.
  fireEvent.pointerDown(document.body);
  fireEvent.click(scrim);
  expect(dismissed).toHaveBeenCalledTimes(1);
});
