import { createRef } from "react";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Heading } from "./Heading";

/* Heading: its level is its place in the outline, its size its look, chosen apart; a focus target is reached by script only. */

test("its level is the element; its size, without one, its level's step", () => {
  const sizes = { 1: "2xl", 2: "xl", 3: "lg", 4: "md", 5: "sm", 6: "xs" } as const;
  for (const level of [1, 2, 3, 4, 5, 6] as const) {
    const { unmount } = render(<Heading level={level}>Voice</Heading>);
    const heading = screen.getByRole("heading", { level, name: "Voice" });
    expect(heading).toHaveClass("ui-heading", `sv-text-${sizes[level]}`);
    expect(heading).not.toHaveAttribute("tabindex");
    unmount();
  }
});

test("a size apart from its level: a step's title is an h2 drawn at 2xl", () => {
  render(<Heading level={2} size="2xl" id="wizard-title" className="wizard-title">Pick a voice</Heading>);
  const heading = screen.getByRole("heading", { level: 2, name: "Pick a voice" });
  expect(heading).toHaveClass("sv-text-2xl", "wizard-title");
  expect(heading).not.toHaveClass("sv-text-xl");
  expect(heading.id).toBe("wizard-title");
});

test("a focus target: focus can be moved to it by script, Tab never stops on it", () => {
  const ref = createRef<HTMLHeadingElement>();
  render(<Heading ref={ref} level={2} focusTarget>Ready</Heading>);
  const heading = screen.getByRole("heading", { name: "Ready" });
  expect(heading).toHaveAttribute("tabindex", "-1");
  ref.current!.focus();
  expect(heading).toHaveFocus();
});
