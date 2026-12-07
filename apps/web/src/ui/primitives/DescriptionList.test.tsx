import { expect, test } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { DescriptionItem, DescriptionList } from "./DescriptionList";

/* DescriptionList: a <dl> of terms and their values, in columns or stacked. */

test("a list of terms, each with its value, in columns by default", () => {
  const { container } = render(<DescriptionList className="model-sheet" aria-label="Model">
    <DescriptionItem term="Size">142 MB</DescriptionItem>
    <DescriptionItem term="Model" translate="no">whisper-small</DescriptionItem>
  </DescriptionList>);
  const list = container.querySelector("dl")!;
  expect(list).toHaveClass("ui-dl", "model-sheet");
  expect(list).toHaveAttribute("data-layout", "columns");
  expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Size", "Model"]);
  expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual(["142 MB", "whisper-small"]);
  // Each pair in its own group (a <div> a <dl> may hold), the value after its term.
  const pair = container.querySelectorAll(".ui-dl-item")[1];
  expect(within(pair as HTMLElement).getByRole("definition")).toHaveAttribute("translate", "no");
  expect(screen.getAllByRole("definition")[0]).not.toHaveAttribute("translate");
});

test("stacked: each term over its value", () => {
  const { container } = render(<DescriptionList layout="stacked"><DescriptionItem term="What happened">It stopped.</DescriptionItem></DescriptionList>);
  expect(container.querySelector("dl")).toHaveAttribute("data-layout", "stacked");
});
