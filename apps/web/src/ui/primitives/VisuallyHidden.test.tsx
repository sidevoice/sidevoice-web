import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { VisuallyHidden } from "./VisuallyHidden";

/* VisuallyHidden: words in the page for assistive technology, clipped to nothing for the eye (base.css `.sr-only`). */

test("a span of words read but not seen, its own class kept beside the one that hides it", () => {
  render(<button type="button">3<VisuallyHidden className="unread" id="unread-words"> unread replies</VisuallyHidden></button>);
  expect(screen.getByRole("button", { name: "3 unread replies" })).toBeInTheDocument();
  const hidden = document.getElementById("unread-words")!;
  expect(hidden.tagName).toBe("SPAN");
  expect(hidden).toHaveClass("sr-only", "unread");
});

test("a paragraph or a div where it holds more than a phrase", () => {
  const { container } = render(<><VisuallyHidden as="p">A paragraph.</VisuallyHidden><VisuallyHidden as="div">A block.</VisuallyHidden></>);
  expect(container.querySelector("p.sr-only")).toHaveTextContent("A paragraph.");
  expect(container.querySelector("div.sr-only")).toHaveTextContent("A block.");
});

test("a live region: a polite one is a status, an assertive one an alert; none without announce", () => {
  const { rerender } = render(<VisuallyHidden announce="polite">Machine forgotten</VisuallyHidden>);
  expect(screen.getByRole("status")).toHaveTextContent("Machine forgotten");
  rerender(<VisuallyHidden announce="assertive">Could not forget it</VisuallyHidden>);
  expect(screen.getByRole("alert")).toHaveTextContent("Could not forget it");
  rerender(<VisuallyHidden>Quiet</VisuallyHidden>);
  expect(screen.getByText("Quiet")).not.toHaveAttribute("role");
});
