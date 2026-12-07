import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRef } from "react";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Text } from "./Text";

/* Text: words on the type scale (base.css `.sv-text-*`), in the theme's tones, as the element the words are. */

test("a paragraph by default, on no step of its own: it takes the size of where it sits", () => {
  const ref = createRef<HTMLElement>();
  render(<Text ref={ref} className="wizard-note">Pick a voice.</Text>);
  const text = screen.getByText("Pick a voice.");
  expect(ref.current).toBe(text);
  expect(text.tagName).toBe("P");
  expect(text.className).toBe("ui-text wizard-note");
  expect(text).not.toHaveAttribute("data-tone");
  expect(text).not.toHaveAttribute("data-weight");
});

test("a size is its step of the scale; tone and weight are said as attributes the stylesheet reads", () => {
  render(<Text as="span" size="sm" tone="danger" weight="semibold">Could not connect</Text>);
  const text = screen.getByText("Could not connect");
  expect(text.tagName).toBe("SPAN");
  expect(text).toHaveClass("ui-text", "sv-text-sm");
  expect(text).toHaveAttribute("data-tone", "danger");
  expect(text).toHaveAttribute("data-weight", "semibold");
});

test("each element it may be", () => {
  for (const as of ["p", "span", "div", "strong", "em", "small", "code"] as const) {
    const { container, unmount } = render(<Text as={as}>words</Text>);
    expect(container.firstElementChild!.tagName.toLowerCase()).toBe(as);
    unmount();
  }
});

test("announce makes it a live region: polite a status, assertive an alert", () => {
  const { rerender } = render(<Text announce="polite">Starting…</Text>);
  expect(screen.getByRole("status")).toHaveTextContent("Starting…");
  rerender(<Text announce="assertive">The microphone is blocked</Text>);
  expect(screen.getByRole("alert")).toHaveTextContent("The microphone is blocked");
});

test("truncate: one line its stylesheet cuts, the same element, its ref still the caller's", () => {
  const ref = createRef<HTMLElement>();
  render(<Text ref={ref} as="span" truncate>a very long machine name that runs out of room</Text>);
  const text = screen.getByText("a very long machine name that runs out of room");
  expect(text).toHaveAttribute("data-truncate");
  expect(ref.current).toBe(text);
  // Not cut (jsdom lays nothing out): no tooltip, and no stop for Tab.
  expect(text).not.toHaveAttribute("tabindex");
});

test("the stylesheet: a said tone or weight wins over the scale's own, and a cut text is one blocked line", () => {
  const css = readFileSync(resolve(process.cwd(), "src/ui/styles/components.css"), "utf8");
  for (const [tone, ink] of [["default", "--sv-text"], ["muted", "--sv-text-muted"], ["positive", "--sv-positive"], ["warning", "--sv-warning"], ["danger", "--sv-danger"]])
    expect(css).toContain(`.ui-text[data-tone="${tone}"] { color: var(${ink}); }`);
  for (const weight of ["regular", "medium", "semibold", "bold"]) expect(css).toContain(`.ui-text[data-weight="${weight}"] { font-weight: var(--sv-weight-${weight}); }`);
  expect(css).toMatch(/\.ui-text\[data-truncate\] \{ display: block;[^}]*text-overflow: ellipsis; white-space: nowrap; \}/);
});
