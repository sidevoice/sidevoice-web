import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Section } from "./Card";

/* Section: its title names it (aria-labelledby); without one, nothing names it and no empty head is drawn. */

test("titled, its heading names the section, its description under it", () => {
  render(<Section id="voice" title="Voice" description="How it sounds."><p>body</p></Section>);
  const section = screen.getByRole("region", { name: "Voice" });
  expect(section).toHaveAttribute("id", "voice");
  expect(section.querySelector(".ui-section-head .ui-section-title")).toHaveTextContent("Voice");
  expect(section.querySelector(".ui-section-description")).toHaveTextContent("How it sounds.");
  expect(section.querySelector(".ui-section-body")).toHaveTextContent("body");
});

test("without a title: no heading and nothing naming it; with nothing for its head, no head at all", () => {
  const { container, rerender } = render(<Section id="machines"><p>body</p></Section>);
  const section = container.querySelector("section.ui-section")!;
  expect(section).not.toHaveAttribute("aria-labelledby");
  expect(section.querySelector(".ui-section-head, .ui-section-title")).toBeNull();
  expect(section.querySelector(".ui-section-body")).toHaveTextContent("body");
  // A description or actions alone still have their head, with no heading in it.
  rerender(<Section id="machines" description="Said first."><p>body</p></Section>);
  expect(container.querySelector(".ui-section-head .ui-section-description")).toHaveTextContent("Said first.");
  expect(container.querySelector(".ui-section-title")).toBeNull();
  expect(container.querySelector("section")).not.toHaveAttribute("aria-labelledby");
});
