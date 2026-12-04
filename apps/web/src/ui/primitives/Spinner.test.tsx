import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Spinner } from "./Spinner";
import { Button } from "./Button";

/* The Spinner: a ring that turns, saying nothing by itself (the words beside it do), unless it stands alone with a name. */

test("by itself it is hidden from assistive technology, centred over its box; inline, in the line", () => {
  const { container, rerender } = render(<Spinner />);
  const spinner = container.querySelector(".ui-spinner")!;
  expect(spinner).toHaveAttribute("aria-hidden", "true");
  expect(spinner).not.toHaveAttribute("role");
  expect(spinner).not.toHaveClass("ui-spinner--inline");
  rerender(<Spinner inline className="row-wait" />);
  expect(container.querySelector(".ui-spinner")).toHaveClass("ui-spinner--inline", "row-wait");
});

test("inline, it keeps its box outside a flex row too (an inline span would drop its size)", () => {
  const css = readFileSync(resolve(process.cwd(), "src/ui/styles/components.css"), "utf8");
  expect(css).toMatch(/\.ui-spinner--inline \{[^}]*display: inline-block;/);
});

test("with a name, where no words beside it say the wait, it is an image of that name", () => {
  render(<Spinner inline label="Loading voices" />);
  const spinner = screen.getByRole("img", { name: "Loading voices" });
  expect(spinner).not.toHaveAttribute("aria-hidden");
});

test("a busy Button's spinner is this one, hidden: the button's name stays its words", () => {
  render(<Button variant="primary" loading>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  expect(button.querySelector(":scope > .ui-spinner")).toHaveAttribute("aria-hidden", "true");
});
